# Base de datos de Minerva

Esquema de PostgreSQL a la migración de Alembic **`014_service_principals`**, sacado con
`pg_dump --schema-only`. Al agregar una migración que cambie tablas, actualizar este diagrama.

Todos los `id` son `varchar` (UUID en texto). Ninguna FK declara `ON DELETE`: borrar un padre con
hijos falla.

## Diagrama

```mermaid
erDiagram
    applications ||--o{ roles : "define"
    applications ||--o{ permissions : "define"
    applications ||--o{ redirect_uris : "acepta"
    applications ||--o{ manifest_imports : "importa"
    applications |o--o| users : "service_application_id"
    applications ||--o{ auth_codes : "client_id"
    applications ||--o{ refresh_tokens : "client_id"
    applications |o--o{ credential_tokens : "destino del enlace"
    applications |o--o{ audit_logs : "contexto"

    users ||--o{ user_roles : ""
    roles ||--o{ user_roles : ""
    roles ||--o{ role_permissions : ""
    permissions ||--o{ role_permissions : ""

    groups ||--o{ group_users : ""
    users ||--o{ group_users : ""
    groups ||--o{ group_roles : ""
    roles ||--o{ group_roles : ""

    users ||--o{ auth_codes : "user_id"
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ credential_tokens : "user_id"
    users |o--o{ credential_tokens : "created_by"
    users |o--o{ audit_logs : "actor_user_id"

    applications {
        varchar id PK
        varchar name
        varchar slug UK
        varchar client_id UK
        varchar client_secret_hash
        varchar status "active"
        varchar homepage_url
        varchar display_name
        varchar logo_url
        varchar brand_color
        varchar description
        timestamp created_at
        timestamp updated_at
    }
    users {
        varchar id PK
        varchar email UK
        varchar full_name
        varchar hashed_password "NULL si kind=service"
        varchar status "active"
        varchar domain
        varchar kind "human o service"
        varchar service_application_id FK,UK
        bool password_change_required
        timestamp last_login_at
        timestamp created_at
        timestamp updated_at
    }
    roles {
        varchar id PK
        varchar application_id FK
        varchar name
        varchar slug "UK con application_id"
        varchar description
        timestamp created_at
        timestamp updated_at
    }
    permissions {
        varchar id PK
        varchar application_id FK
        varchar name
        varchar slug "app.recurso.accion, UK con application_id"
        varchar description
        timestamp created_at
        timestamp updated_at
    }
    user_roles {
        varchar user_id PK,FK
        varchar role_id PK,FK
    }
    role_permissions {
        varchar role_id PK,FK
        varchar permission_id PK,FK
    }
    groups {
        varchar id PK
        varchar name
        varchar slug UK
        varchar description
        varchar source
        varchar external_group_id
        timestamp created_at
        timestamp updated_at
    }
    group_users {
        varchar group_id PK,FK
        varchar user_id PK,FK
    }
    group_roles {
        varchar group_id PK,FK
        varchar role_id PK,FK
    }
    redirect_uris {
        varchar id PK
        varchar application_id FK
        varchar uri "UK con application_id"
        varchar environment "production"
    }
    auth_codes {
        varchar id PK
        varchar code UK
        varchar client_id FK
        varchar user_id FK
        varchar redirect_uri
        varchar scope
        varchar code_challenge
        varchar code_challenge_method
        varchar nonce
        int auth_time
        bool used
        timestamp expires_at
        timestamp created_at
    }
    refresh_tokens {
        varchar id PK
        varchar token_hash UK
        varchar family_id "indexado"
        varchar user_id FK
        varchar client_id FK
        varchar scope
        varchar access_jti
        varchar status "active"
        timestamp expires_at
        timestamp created_at
    }
    credential_tokens {
        varchar id PK
        varchar user_id FK
        varchar token_hash UK
        varchar purpose
        varchar application_id FK
        varchar created_by FK
        timestamp expires_at
        timestamp used_at
        timestamp created_at
    }
    manifest_imports {
        varchar id PK
        varchar application_id FK
        varchar application_code
        varchar source
        varchar checksum
        varchar status "success"
        varchar message
        int permissions_count
        int roles_count
        timestamp created_at
    }
    audit_logs {
        varchar id PK
        varchar actor_user_id FK
        varchar action
        varchar target_type
        varchar target_id
        varchar application_id FK
        varchar ip_address
        varchar user_agent
        json metadata
        timestamp created_at
    }
    signing_keys {
        varchar id PK
        varchar kid UK
        varchar algorithm "RS256"
        varchar private_key_pem
        varchar public_key_pem
        varchar status "active, pending, ..."
        timestamptz created_at
        timestamptz rotated_at
    }
```

## Por dominio

| Dominio | Tablas | Nota |
|---|---|---|
| Catálogo de apps | `applications`, `redirect_uris`, `manifest_imports` | Cada app es un cliente OAuth; el manifiesto llena roles y permisos |
| Autorización | `roles`, `permissions`, `role_permissions` | Roles y permisos son **por aplicación** (`slug` único dentro de la app) |
| Asignación | `user_roles`, `groups`, `group_users`, `group_roles` | Un usuario recibe roles directos o vía grupo |
| Identidad | `users` | `kind=service` (migración 014): cuenta de servicio ligada 1:1 a una app, sin contraseña |
| Flujo OIDC | `auth_codes`, `refresh_tokens` | FK por `applications.client_id`, no por `id`; los refresh rotan por `family_id` |
| Credenciales | `credential_tokens` | Alta y reseteo de contraseña; `application_id` es la app a la que vuelve la persona (013) |
| Firma | `signing_keys` | Índices parciales: a lo sumo una clave `active` y una `pending` |
| Auditoría | `audit_logs` | `target_type` + `target_id` es polimórfico, sin FK |

Fuera de la BD: las sesiones del panel (`__Host-minerva_sid`) viven en Redis.
