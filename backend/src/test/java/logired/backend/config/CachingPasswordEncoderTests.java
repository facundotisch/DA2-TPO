package logired.backend.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class CachingPasswordEncoderTests {

    /** BCrypt real, contando cuántas veces se verifica. */
    private static final class BCryptContado implements PasswordEncoder {
        private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(4);
        private final AtomicInteger verificaciones = new AtomicInteger();

        @Override
        public String encode(CharSequence rawPassword) {
            return bcrypt.encode(rawPassword);
        }

        @Override
        public boolean matches(CharSequence rawPassword, String encodedPassword) {
            verificaciones.incrementAndGet();
            return bcrypt.matches(rawPassword, encodedPassword);
        }
    }

    /** Reloj que avanza solo cuando el test lo pide. */
    private static final class RelojManual extends Clock {
        private Instant ahora = Instant.parse("2026-11-29T21:00:00Z");

        void avanzar(Duration duracion) {
            ahora = ahora.plus(duracion);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return ahora;
        }
    }

    private BCryptContado bcrypt;
    private RelojManual reloj;
    private CachingPasswordEncoder encoder;
    private String hash;

    @BeforeEach
    void preparar() {
        bcrypt = new BCryptContado();
        reloj = new RelojManual();
        encoder = new CachingPasswordEncoder(bcrypt, Duration.ofMinutes(5), 3, reloj);
        hash = encoder.encode("clave-correcta");
    }

    @Test
    void unaContraseniaCorrectaSeVerificaConBCryptUnaSolaVezMientrasEstaVigente() {
        assertTrue(encoder.matches("clave-correcta", hash));
        assertTrue(encoder.matches("clave-correcta", hash));
        assertTrue(encoder.matches("clave-correcta", hash));
        assertEquals(1, bcrypt.verificaciones.get());
    }

    @Test
    void unaContraseniaIncorrectaSiemprePasaPorBCryptYNoSeRecuerda() {
        assertFalse(encoder.matches("clave-mala", hash));
        assertFalse(encoder.matches("clave-mala", hash));
        assertEquals(2, bcrypt.verificaciones.get());
        assertEquals(0, encoder.entradas());
    }

    @Test
    void alVencerLaVigenciaSeVuelveAVerificarConBCrypt() {
        assertTrue(encoder.matches("clave-correcta", hash));
        reloj.avanzar(Duration.ofMinutes(5));
        assertTrue(encoder.matches("clave-correcta", hash));
        assertEquals(2, bcrypt.verificaciones.get());
    }

    @Test
    void siCambiaLaContraseniaGuardadaLaEntradaAnteriorNoSirve() {
        assertTrue(encoder.matches("clave-correcta", hash));
        String hashNuevo = encoder.encode("clave-nueva");
        assertFalse(encoder.matches("clave-correcta", hashNuevo));
        assertTrue(encoder.matches("clave-nueva", hashNuevo));
        assertEquals(3, bcrypt.verificaciones.get());
    }

    @Test
    void noCreceMasAllaDelMaximoDeEntradas() {
        for (int i = 0; i < 10; i++) {
            String otraClave = "clave-" + i;
            assertTrue(encoder.matches(otraClave, encoder.encode(otraClave)));
        }
        assertTrue(encoder.entradas() <= 3);
    }

    @Test
    void valoresNulosSeDelegan() {
        assertFalse(encoder.matches("clave-correcta", null));
        assertFalse(encoder.matches("clave-correcta", ""));
    }

    @Test
    void rechazaConfiguracionesInvalidas() {
        assertThrows(IllegalArgumentException.class,
                () -> new CachingPasswordEncoder(bcrypt, Duration.ZERO, 10));
        assertThrows(IllegalArgumentException.class,
                () -> new CachingPasswordEncoder(bcrypt, Duration.ofMinutes(1), 0));
    }
}
