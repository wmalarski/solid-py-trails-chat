from urllib.parse import urlparse

from workers import Response, WorkerEntrypoint

from chat import handle_chat


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        url = urlparse(request.url)

        if url.path == "/health":
            return Response.from_json({"ok": True})

        if url.path == "/chat":
            if request.method != "POST":
                return Response("Method not allowed", status=405)
            return await handle_chat(request, self.env)

        return Response("Not found", status=404)
