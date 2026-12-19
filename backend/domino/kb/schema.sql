-- Base de conocimiento del agente GroundZero (Neon · proyecto groundbreakers).
-- Cada fila guarda su fuente y si el dato es real, sintético o pendiente de validar con un mentor.
-- Idempotente: se aplica antes de cada carga.

create table if not exists kb_fuente (
    id text primary key,
    comuna text,
    capa text not null,
    prioridad text,
    agentes_destino text[] not null default '{}',
    titulo text not null,
    institucion text,
    url_oficial text,
    archivo_local text,
    formato_origen text,
    origen_dato text not null check (origen_dato in ('real', 'sintetico', 'pendiente_validacion_mentor')),
    fecha_publicacion text,
    ultima_modificacion text,
    fecha_extraccion date not null,
    vigencia text not null check (vigencia in ('vigente', 'en_tramite', 'derogado', 'no_verificado')),
    estado_extraccion text not null,
    requiere_revision_humana boolean not null default false,
    sha256 text,
    notas text
);

create table if not exists kb_norma_zona (
    rule_id text primary key,
    comuna text not null,
    zona text not null,
    origen_dato text not null check (origen_dato in ('real', 'sintetico', 'pendiente_validacion_mentor')),
    pisos_max_base integer,
    altura_max_base_m numeric,
    constructibilidad_max numeric,
    ocupacion_suelo_max numeric,
    ocupacion_suelo_pisos_superiores numeric,
    subdivision_minima_m2 numeric,
    cita_exacta text not null,
    cita_textual_breve text,
    pagina_pdf integer,
    url_fuente text,
    source_id text not null references kb_fuente (id),
    vigente_desde text,
    requiere_revision_humana boolean not null default false,
    detalle jsonb not null default '{}'
);
create index if not exists kb_norma_zona_lookup on kb_norma_zona (lower(comuna), upper(zona));

create table if not exists kb_fragmento (
    id text primary key,
    source_id text not null references kb_fuente (id),
    comuna text,
    articulo text,
    titulo text,
    pagina_pdf integer not null,
    texto text not null,
    busqueda tsvector generated always as (
        to_tsvector('spanish', coalesce(articulo, '') || ' ' || coalesce(titulo, '') || ' ' || texto)
    ) stored
);
create index if not exists kb_fragmento_busqueda on kb_fragmento using gin (busqueda);

create table if not exists kb_punto_referencia (
    id text primary key,
    comuna text not null,
    tipo text not null,
    descripcion text not null,
    lat double precision not null,
    lon double precision not null,
    zona_prc text,
    zona_verificada boolean not null default false,
    fuente text,
    url text,
    origen_dato text not null check (origen_dato in ('real', 'sintetico', 'pendiente_validacion_mentor')),
    notas text
);

create table if not exists kb_edificio (
    id text primary key,
    comuna text not null,
    punto_referencia_id text not null references kb_punto_referencia (id),
    nombre text not null,
    direccion text not null,
    lat double precision,
    lon double precision,
    distancia_m integer not null,
    metodo_distancia text not null,
    pisos integer,
    pisos_fuente text,
    destino text not null,
    estado text not null,
    precio_desde_proyecto_uf numeric,
    superficies_publicadas text,
    fuente_nombre text,
    url_fuente text,
    fecha_dato date not null,
    origen_dato text not null check (origen_dato in ('real', 'sintetico', 'pendiente_validacion_mentor')),
    notas text
);

create table if not exists kb_unidad (
    id text primary key,
    edificio_id text not null references kb_edificio (id) on delete cascade,
    tipologia text,
    precio_uf numeric not null,
    tipo_precio text not null,
    superficie_m2 numeric not null,
    tipo_superficie text not null,
    superficie_total_m2 numeric,
    uf_por_m2 numeric not null,
    url_fuente text,
    observacion text
);

create table if not exists kb_parametro (
    clave text primary key,
    valor numeric,
    valor_rango numeric[],
    unidad text,
    fecha_referencia date,
    fuente text,
    url_fuente text,
    origen_dato text not null check (origen_dato in ('real', 'sintetico', 'pendiente_validacion_mentor')),
    validacion jsonb,
    notas text
);
