from typing import Literal

from pydantic import BaseModel, Field

# Mirrors packages/contracts/schema/chat.schema.json.
# Update both files together, or generate this module from the schema.

# Keep in step with MAX_CHAT_MESSAGES, MAX_CHAT_MESSAGE_CHARS,
# MAX_CHAT_ROUTES, MAX_CHAT_ROUTE_POINTS, and MAX_CHAT_ROUTE_NAME_CHARS in
# packages/contracts/src/chat.ts.
MAX_CHAT_MESSAGES = 50
MAX_CHAT_MESSAGE_CHARS = 4_000
MAX_CHAT_ROUTES = 5
MAX_CHAT_ROUTE_POINTS = 200
MAX_CHAT_ROUTE_NAME_CHARS = 120


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)


class ChatRoutePoint(BaseModel):
    name: str
    detail: str | None
    kind: Literal["place", "endpoint", "custom"]
    # [longitude, latitude], matching GeoJSON axis order.
    coordinates: tuple[float, float]


class ChatRoute(BaseModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1, max_length=MAX_CHAT_ROUTE_NAME_CHARS)
    done: bool
    points: list[ChatRoutePoint] = Field(max_length=MAX_CHAT_ROUTE_POINTS)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_CHAT_MESSAGES)
    routes: list[ChatRoute] = Field(default_factory=list, max_length=MAX_CHAT_ROUTES)


class ChatDeltaEvent(BaseModel):
    type: Literal["delta"]
    text: str


class ChatDoneEvent(BaseModel):
    type: Literal["done"]


class ChatErrorEvent(BaseModel):
    type: Literal["error"]
    message: str


ChatEvent = ChatDeltaEvent | ChatDoneEvent | ChatErrorEvent
