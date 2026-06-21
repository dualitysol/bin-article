FROM node:22-alpine

WORKDIR /app

# Install build tools for native deps (if any)
RUN apk add --no-cache curl

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm install

# Copy source code
COPY src/ ./src/
COPY benchmarks/ ./benchmarks/
COPY tests/ ./tests/

# Generate payload
RUN node benchmarks/generate-payload.js

# Expose ports
EXPOSE 3001 3002

# Default: run tests
CMD ["node", "--expose-gc", "tests/optimization.test.js"]
