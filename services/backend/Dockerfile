FROM golang:1.24-alpine AS builder

WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/loba-api ./cmd/api \
    && CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/loba-migrate ./cmd/migrate \
    && CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/loba-ingest ./cmd/ingest \
    && CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/loba-worker ./cmd/worker

FROM gcr.io/distroless/static-debian12:nonroot

WORKDIR /app
COPY --from=builder /out/loba-api /usr/local/bin/loba-api
COPY --from=builder /out/loba-migrate /usr/local/bin/loba-migrate
COPY --from=builder /out/loba-ingest /usr/local/bin/loba-ingest
COPY --from=builder /out/loba-worker /usr/local/bin/loba-worker
COPY migrations /app/migrations

USER nonroot:nonroot
EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/loba-api"]
