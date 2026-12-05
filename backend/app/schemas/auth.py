from pydantic import BaseModel, EmailStr, Field


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class EmailRequest(BaseModel):
    email: EmailStr


class TokenRequest(BaseModel):
    token: str = Field(min_length=32, max_length=256)


class PasswordReset(TokenRequest):
    password: str = Field(min_length=12, max_length=128)


class UserView(BaseModel):
    id: int
    email: EmailStr
    role: str
    email_verified: bool
