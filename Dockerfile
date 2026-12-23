# Stage 1: build the dashboard. Node and node_modules stay in this stage only.
FROM node:20-slim AS frontend
WORKDIR /build
COPY dashboard/frontend/package.json dashboard/frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY dashboard/frontend/ ./
RUN npm run build

# Stage 2: the lab. Python plus the tools challenge 9 shells out to (ping,
# traceroute, DNS). Nothing here needs Node at runtime.
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    supervisor \
    curl \
    iputils-ping \
    traceroute \
    dnsutils \
    net-tools \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies before copying the code, so code changes don't
# reinstall them.
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy project files (.dockerignore keeps .env, .git and node_modules out)
COPY . /app/

# The built dashboard. FastAPI serves dashboard/frontend/dist when that directory exists.
COPY --from=frontend /build/dist /app/dashboard/frontend/dist

# Copy supervisord configuration
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# startup.sh writes the challenge fixtures, then starts the processes for this role.
RUN chmod +x /app/startup.sh

EXPOSE 8081 9001 9002 9003 9004 9005 9006 9007 9008 9009 9010 9011 9012 9013 9014 9015

# Gateway and single-container roles serve the dashboard. A player container
# only listens on the challenge ports, so either response means the process is up.
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
    CMD curl -fs http://localhost:8081/health >/dev/null 2>&1 \
        || curl -s -o /dev/null --max-time 5 http://localhost:9001/mcp \
        || exit 1

CMD ["./startup.sh"]
