from pydantic import BaseModel, EmailStr, Field, field_validator


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class EmailRequest(BaseModel):
    email: EmailStr


class TokenRequest(BaseModel):
    token: str = Field(min_length=32, max_length=256)


class VerificationCodeRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class PasswordReset(TokenRequest):
    password: str = Field(min_length=12, max_length=128)


class UserView(BaseModel):
    id: int
    email: EmailStr
    email_verified: bool
    first_name: str | None = None
    last_name: str | None = None
    card_number: str | None = None
    vehicle_plate: str | None = None


class UserProfileUpdate(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    card_number: str | None = Field(default=None, max_length=64)
    vehicle_plate: str | None = Field(default=None, min_length=2, max_length=24)

    @field_validator("first_name", "last_name", "card_number", "vehicle_plate", mode="before")
    @classmethod
    def trim_profile_values(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("vehicle_plate")
    @classmethod
    def normalize_vehicle_plate(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        normalized = "".join(value.split()).upper()
        if not 2 <= len(normalized) <= 24 or not all(char.isalnum() or char == "-" for char in normalized):
            raise ValueError("Enter a valid vehicle plate using letters, numbers, and hyphens.")
        return normalized
