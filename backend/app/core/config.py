from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "postgresql+psycopg://localhost/cu_parking"
    allowed_email_domain: str = "cu.edu.ge"

    model_config = SettingsConfigDict(case_sensitive=False)


settings = Settings()
