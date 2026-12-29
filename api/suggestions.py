# Vercel only looks for server code in a root api/ folder, so this file points it to the real code in backend/.
from backend.suggestions.api import app
