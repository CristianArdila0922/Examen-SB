package com.logitrack.model;

import com.logitrack.audit.AuditableEntity;
import com.logitrack.audit.AuditoriaListener;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

/**
 * Producto almacenado en las bodegas. El campo {@code stock} representa
 * el stock global (suma de todas las bodegas); el stock por bodega se
 * gestiona en la entidad {@link Inventario}.
 */
@Entity
@Table(name = "productos")
@EntityListeners(AuditoriaListener.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Producto extends BaseEntity implements AuditableEntity {

    @Column(nullable = false, unique = true)
    private String nombre;

    @Column(nullable = false)
    private String categoria;

    @Column(nullable = false)
    private Integer stock;

    @Column(nullable = false)
    private BigDecimal precio;

    @Transient
    private String auditSnapshot;

    @Override
    public String getEntityName() {
        return "Producto";
    }
}


/* Cambios por el examen */

package com.travelnow.inventario.model;

import jakarta.persistence.*;

@Entity
@Table(name = "producto")
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;

    @Column(nullable = false)
    private String nombre;

    @Column(nullable = false)
    private Integer stock;

    @ManyToOne (fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "bodega_id", nullable = false)
    private Bodega bodega;

    public Producto {
    }

    public Producto(string nombre, integer stock, Bodega bodega) {
        this.nombre = nombre;
        this.stock = stock;
        this.bodega = bodega;
    }

    public long getId() {
        return id;
    }

    public void setId(long id) {
        this.id = id;
    }

    public String getNombre() {
        return nombre;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public Integer getStock() {
        return stock;
    }

    public void setStock(Integer stock) {
        this.stock = stock;
    }

    public Bodega getBodega() {
        return bodega;
    }

    public void setBodega(Bodega bodega) {
        this.bodega = bodega;
    }
}