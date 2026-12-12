from typing import Literal

from pydantic import BaseModel, Field

# Mirrors packages/contracts/schema/chat.schema.json.
# Update both files together, or generate this module from the schema.

# Keep in step with MAX_CHAT_MESSAGES and MAX_CHAT_MESSAGE_CHARS in
# packages/contracts/src/chat.ts.
MAX_CHAT_MESSAGES = 50
MAX_CHAT_MESSAGE_CHARS = 4_000


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_CHAT_MESSAGES)


class ChatDeltaEvent(BaseModel):
    type: Literal["delta"]
    text: str


class ChatDoneEvent(BaseModel):
    type: Literal["done"]


class ChatErrorEvent(BaseModel):
    type: Literal["error"]
    message: str


ChatEvent = ChatDeltaEvent | ChatDoneEvent | ChatErrorEvent
