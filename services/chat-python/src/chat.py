"""Chat orchestration.

This module is the only place that should know how the model is called. The
gateway Worker streams whatever this returns straight to the browser, so keep
the response a `text/event-stream` once the stub is replaced.
"""

from workers import Response

from contracts import ChatRequest

SSE_HEADERS = {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache",
    "connection": "keep-alive",
}


async def handle_chat(request, env):
    payload = ChatRequest.model_validate(await request.json())
    print(
        f"chat request with {len(payload.messages)} message(s) and {len(payload.routes)} route(s)"
    )

    # TODO: replace this stub with a Workers AI streaming call. The AI binding
    # is available as `env.AI` once declared in wrangler.jsonc, for example:
    #
    #   stream = await env.AI.run(
    #       "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    #       {"messages": [...], "stream": True},
    #   )
    #   return Response(stream, headers=SSE_HEADERS)
    #
    # Emit one JSON object per `data:` line using the shapes in contracts.py.
    event = 'data: {"type":"error","message":"Python chat backend is not implemented yet."}\n\n'
    return Response(event, headers=SSE_HEADERS)
