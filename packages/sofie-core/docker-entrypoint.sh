#!/bin/sh

# Run in production mode, unless it has been overridden
export NODE_ENV="${NODE_ENV:-production}"

# Start the server
cd /opt/core/packages/sofie-core
# exec, so that node receives the signals from the container runtime (eg SIGTERM to shut down)
exec node dist/main.js
