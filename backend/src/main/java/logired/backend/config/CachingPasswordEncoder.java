package logired.backend.config;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Recuerda por unos minutos las verificaciones de contraseña que salieron bien.
 *
 * Con HTTP Basic cada request trae la contraseña y BCrypt tiene que verificarla de nuevo.
 * BCrypt es lento a propósito (decenas de ms por verificación), así que con muchos usuarios
 * concurrentes la CPU se va en eso y los tiempos de respuesta se disparan.
 *
 * Seguridad:
 * - La contraseña se sigue guardando con BCrypt; este caché solo vive en memoria.
 * - No guarda contraseñas: guarda un HMAC-SHA256 de (contraseña + hash guardado) con una
 *   clave aleatoria que se genera al arrancar y nunca sale del proceso.
 * - Solo recuerda aciertos: una contraseña incorrecta siempre pasa por BCrypt, así que la
 *   fuerza bruta cuesta lo mismo que antes (y además la frena el rate limiting).
 * - Como la clave incluye el hash guardado, si el usuario cambia la contraseña la entrada
 *   anterior ya no coincide.
 */
public class CachingPasswordEncoder implements PasswordEncoder {

    private final PasswordEncoder delegate;
    private final Duration vigencia;
    private final int maximoEntradas;
    private final Clock reloj;
    private final SecretKeySpec clave;
    private final Map<String, Instant> verificadas = new ConcurrentHashMap<>();

    public CachingPasswordEncoder(PasswordEncoder delegate, Duration vigencia, int maximoEntradas) {
        this(delegate, vigencia, maximoEntradas, Clock.systemUTC());
    }

    CachingPasswordEncoder(PasswordEncoder delegate, Duration vigencia, int maximoEntradas, Clock reloj) {
        if (vigencia.isNegative() || vigencia.isZero() || maximoEntradas < 1) {
            throw new IllegalArgumentException("La vigencia y el máximo de entradas tienen que ser positivos.");
        }
        this.delegate = delegate;
        this.vigencia = vigencia;
        this.maximoEntradas = maximoEntradas;
        this.reloj = reloj;
        byte[] secreto = new byte[32];
        new SecureRandom().nextBytes(secreto);
        this.clave = new SecretKeySpec(secreto, "HmacSHA256");
    }

    @Override
    public String encode(CharSequence rawPassword) {
        return delegate.encode(rawPassword);
    }

    @Override
    public boolean matches(CharSequence rawPassword, String encodedPassword) {
        if (rawPassword == null || encodedPassword == null || encodedPassword.isEmpty()) {
            return delegate.matches(rawPassword, encodedPassword);
        }
        String entrada = huella(rawPassword, encodedPassword);
        Instant ahora = reloj.instant();
        Instant vence = verificadas.get(entrada);
        if (vence != null && ahora.isBefore(vence)) {
            return true;
        }
        boolean coincide = delegate.matches(rawPassword, encodedPassword);
        if (coincide) {
            hacerLugar(ahora);
            verificadas.put(entrada, ahora.plus(vigencia));
        } else {
            verificadas.remove(entrada);
        }
        return coincide;
    }

    @Override
    public boolean upgradeEncoding(String encodedPassword) {
        return delegate.upgradeEncoding(encodedPassword);
    }

    int entradas() {
        return verificadas.size();
    }

    private void hacerLugar(Instant ahora) {
        if (verificadas.size() < maximoEntradas) {
            return;
        }
        verificadas.entrySet().removeIf(e -> !ahora.isBefore(e.getValue()));
        if (verificadas.size() >= maximoEntradas) {
            verificadas.clear();
        }
    }

    private String huella(CharSequence rawPassword, String encodedPassword) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(clave);
            mac.update(encodedPassword.getBytes(StandardCharsets.UTF_8));
            mac.update((byte) 0);
            mac.update(rawPassword.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(mac.doFinal());
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HmacSHA256 no está disponible.", exception);
        }
    }
}
