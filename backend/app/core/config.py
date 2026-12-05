from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "postgresql+psycopg://localhost/cu_parking"
    allowed_email_domain: str = "cu.edu.ge"
    public_base_url: str = "http://localhost:8080"
    session_ttl_hours: int = 12
    verification_token_ttl_minutes: int = 30
    password_reset_token_ttl_minutes: int = 30
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "CU Parking <no-reply@localhost>"
    smtp_starttls: bool = True

    model_config = SettingsConfigDict(case_sensitive=False)


settings = Settings()
