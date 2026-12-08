from typing import Literal

from pydantic import BaseModel, Field

# Mirrors packages/contracts/schema/chat.schema.json.
# Update both files together, or generate this module from the schema.


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1)


class ChatDeltaEvent(BaseModel):
    type: Literal["delta"]
    text: str


class ChatDoneEvent(BaseModel):
    type: Literal["done"]


class ChatErrorEvent(BaseModel):
    type: Literal["error"]
    message: str


ChatEvent = ChatDeltaEvent | ChatDoneEvent | ChatErrorEvent
