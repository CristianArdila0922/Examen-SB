package com.logitrack.repository;

import com.logitrack.model.Bodega;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BodegaRepository extends JpaRepository<Bodega, Long> {

    Optional<Bodega> findByNombre(String nombre);

    boolean existsByNombre(String nombre);
}


/* Cambios por el examen */


package com.travelnow.inventario.repository;

import com.travelnow.inventario.model.Bodega;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BodegaRepository extends JpaRepository<Bodega, long> {
}