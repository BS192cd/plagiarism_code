FROM node:18-alpine

WORKDIR /app

# Step 1: Copy only package files for dependency caching
COPY package*.json ./

# Step 2: Install dependencies (this layer will be cached if package.json doesn't change)
RUN npm ci --omit=dev

# Step 3: Copy source code (separate layers for better caching)
COPY src/ ./src/
COPY public/ ./public/

EXPOSE 3000

CMD ["npm", "start"]