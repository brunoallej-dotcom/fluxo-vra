# Limpeza diária dos dados vencidos (RLD-75)

Apaga só leads, rastreios e contadores cujo prazo já passou. A imagem do
serviço precisa conter `lib/cleanup/`. Ensaio, que só conta:

```sh
docker exec $(docker ps -q -f label=com.docker.swarm.service.name=fluxo-leads_leads) node lib/cleanup/cli.js --dry-run
```

Instalar o relógio, na raiz do repositório:

```sh
install -m 644 deploy/vps/cleanup/fluxo-cleanup.service deploy/vps/cleanup/fluxo-cleanup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now fluxo-cleanup.timer
```

Resultado: `journalctl -u fluxo-cleanup.service -n 10 --no-pager`.
