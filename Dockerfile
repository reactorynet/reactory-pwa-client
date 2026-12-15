# Base image is a build arg so each environment can use its own approved
# registry. Override with `--build-arg NGINX_BASE_IMAGE=<image>`, or set
# NGINX_BASE_IMAGE in config/env/<config>/.env.build.<env> for bin/podman-build.sh.
# Default: nginx's unprivileged image from ECR Public. nginx 1.30.7 carries the
# CVE fix; the image runs as the non-root nginx user (uid 101) and listens on 8080.
ARG NGINX_BASE_IMAGE=public.ecr.aws/nginx/nginx-unprivileged:1.30.7-alpine

# The static files, readable by every user. They keep the permissions they arrive with, and some
# archive tools restore folders that only their owner can open. nginx then answers 404 for every
# file in them, while the page itself still loads.
FROM ${NGINX_BASE_IMAGE} AS static-files

ARG REACTORY_CONFIG_ID=booktutor
ARG REACTORY_ENV_ID=podman

# Owned by the nginx user here, so that it may change the permissions
COPY --chown=101:101 build/${REACTORY_CONFIG_ID}/${REACTORY_ENV_ID}/ /tmp/html/
RUN chmod -R a+rX /tmp/html

FROM ${NGINX_BASE_IMAGE}

# SPA routing and cache headers; fail the build on an invalid config
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
RUN nginx -t

# Copy build artifacts into nginx html root; fail the build if the nginx user can't read them all
COPY --from=static-files --chown=0:0 /tmp/html/ /usr/share/nginx/html/
RUN find /usr/share/nginx/html -type f -exec cat {} + > /dev/null

EXPOSE 8080

# Container policies want a health check. Kubernetes runs its own probes and ignores this.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
