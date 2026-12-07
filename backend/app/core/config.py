from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "postgresql+psycopg://localhost/cu_parking"
    app_secret: str | None = None
    allowed_email_domain: str = "cu.edu.ge"
    public_base_url: str = "http://localhost:8080"
    session_ttl_hours: int = 12
    verification_token_ttl_minutes: int = 10
    password_reset_token_ttl_minutes: int = 30
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "CU Parking <no-reply@localhost>"
    smtp_starttls: bool = True
    parking_timezone: str = "Asia/Tbilisi"
    parking_open_hour: int = 7
    parking_standard_rate_gel: float = 2.0
    parking_vip_rate_gel: float = 4.0
    parking_peak_start_hour: int = 16
    parking_peak_end_hour: int = 20
    parking_peak_multiplier: float = 1.5
    parking_peak_grace_minutes: int = 15
    parking_min_reservation_minutes: int = 60
    parking_refund_window_minutes: int = 5

    model_config = SettingsConfigDict(case_sensitive=False)


settings = Settings()
