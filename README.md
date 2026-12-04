# NDI 2026 - Tarpaud

## Prérequis

- Docker
- Docker compose
- git
- config réseau potentiellement nescessaire

## Déploiement

```sh
git clone https://github.com/Les-Agneaux/NDI-Tarpaud.git

cd NDI-Tarpaud/

sudo docker compose -f docker-compose.prod.yml up -d
```

## Ports ouverts

| Service | Port |
| ------- | ---- |
| Web     | 8080 |
| Game    | 8081 |

