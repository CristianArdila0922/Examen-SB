package com.logitrack.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.logitrack.audit.AuditableEntity;
import com.logitrack.audit.AuditoriaListener;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;

/**
 * Bodega (almacen). Cada bodega tiene una ubicacion, una capacidad maxima
 * y un encargado responsable.
 */
@Entity
@Table(name = "bodegas")
@EntityListeners(AuditoriaListener.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Bodega extends BaseEntity implements AuditableEntity {

    @Column(nullable = false, unique = true)
    private String nombre;

    @Column(nullable = false)
    private String ubicacion;

    @Column(nullable = false)
    private Integer capacidad;

    private String encargado;

    @Transient
    private String auditSnapshot;

    @Override
    public String getEntityName() {
        return "Bodega";
    }
}

 /** Cambios por el examen**/

package com.travelnow.inventario.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.list;

@Entity
@Table(name = "Bodega")
public class Bodega {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;

    @Column(nullable = false)
    private string nombre;

    @Column(nullable = false)
    private string ubicacion;

    @OneToMany(mappedBy = "Bodega", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonIgnore
    private list<Producto> productos = new ArrayList<>();

    public Bodega() {

    }

    Public Bodega(String nombre, String ubicacion) {
        this.nombre = nombre;
        this.ubicacion = ubicacion;
    }

    public long getId() {
        return id;
    }

    public void  setId(long id) {
        this.id =id;
    }

    public string getNombre() {
        return nombre;
    }

    public void setNombre(string nombre) {
        this.nombre = nombre;
    }

    public string getUbicacion() {
        return ubicacion;
    }

    public void setUbicacion(string ubicacion) {
        this.ubicacion = ubicacion;
    }

    public list<Producto> getProductos() {
        return productos;
    }

    public void setProductos(list<Producto> productos) {
        this.productos = productos;
    }
}