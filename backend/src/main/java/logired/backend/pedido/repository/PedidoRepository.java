package logired.backend.pedido.repository;

import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import logired.backend.pedido.entity.Pedido;

public interface PedidoRepository extends JpaRepository<Pedido, Long> {

	@Query("select pedido from Pedido pedido where pedido.deposito is null")
	List<Pedido> buscarPedidosSinDeposito();

	@Query("select pedido from Pedido pedido where pedido.items is empty")
	List<Pedido> buscarPedidosSinItems();

	/** Pedidos creados por un usuario, filtrados en la base (no en memoria). */
	List<Pedido> findByCreadoPor(String creadoPor, Sort sort);

	Page<Pedido> findByCreadoPor(String creadoPor, Pageable pageable);
}