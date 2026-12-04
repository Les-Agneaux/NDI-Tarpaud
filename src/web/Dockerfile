FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css app.js /usr/share/nginx/html/

# Generate runtime config.js so GAME_URL can be customized via environment variable (defaults to /game/ proxy)
RUN printf '#!/bin/sh\nset -e\nGAME_URL="${GAME_URL:-}"\ncat <<EOF > /usr/share/nginx/html/config.js\nwindow.__MUSEUM_CONFIG__ = { gameUrl: "${GAME_URL}" };\nEOF\n' > /docker-entrypoint.d/40-game-config.sh \
    && chmod +x /docker-entrypoint.d/40-game-config.sh

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
