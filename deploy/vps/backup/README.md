# Backup diário do Firestore

O timer do systemd inicia um contêiner temporário com a imagem local
`fluxo-leads:latest`. A exportação usa a internet para ler o Firestore,
sem publicar portas. O processo no contêiner roda com UID e GID 65532.
O cliente Docker é executado pelo systemd do host.

## Preparar o acesso

Use o terminal do VPS como administrador, na raiz do repositório, depois
de construir a imagem do Fluxo. Verifique se o UID está livre. Se aparecer
uma conta, escolha outro UID livre e ajuste também o grupo, a unidade e os
comandos de instalação antes de prosseguir.

```sh
getent passwd 65532
```

Crie a pasta restrita de configuração.

```sh
install -d -m 700 /etc/fluxo-leads
```

Use uma conta de serviço **distinta**, com acesso de leitura ao Firestore.
O comando avulso `docker run` não recebe os segredos do Swarm. Transfira
a credencial de backup por um canal seguro para o caminho abaixo, com
modo 600 desde a origem. Ela precisa permanecer no VPS para as próximas
execuções. Apague as cópias de transferência, inclusive a do PC.

```sh
chown 65532:65532 /etc/fluxo-leads/sa-key.json
```

```sh
chmod 600 /etc/fluxo-leads/sa-key.json
```

O contêiner lê a credencial em modo somente leitura. As exportações ficam
no disco do VPS, na pasta abaixo.

```sh
install -d -o 65532 -g 65532 -m 700 /var/backups/fluxo
```

## Instalar e testar

O modelo exporta todas as coleções raiz e retém 14 dias. Instale os arquivos
uma vez. Em atualizações, preserve a configuração local.

```sh
install -m 600 deploy/vps/backup/backup.env.example /etc/fluxo-leads/backup.env
```

```sh
install -m 644 deploy/vps/backup/fluxo-backup.service deploy/vps/backup/fluxo-backup.timer /etc/systemd/system/
```

```sh
systemctl daemon-reload
```

Teste uma execução e procure `backup_complete` no diário.

```sh
systemctl start fluxo-backup.service
```

```sh
journalctl -u fluxo-backup.service -n 20 --no-pager
```

Confira o `MANIFEST.json` da exportação, configure uma cópia protegida fora
do VPS e teste a restauração em ambiente isolado antes de ligar o webhook.
O timer executa às 03h30 do horário local e recupera execuções perdidas.

```sh
systemctl enable --now fluxo-backup.timer
```

```sh
systemctl list-timers fluxo-backup.timer
```

Ao atualizar o serviço, mantenha a tag local `fluxo-leads:latest` apontando
para a versão testada. Para interromper só os próximos backups do Fluxo,
preservando os dados já exportados, use o comando abaixo.

```sh
systemctl disable --now fluxo-backup.timer
```

## Recuperar dados

A recuperação **só cria o que falta**: documento que já existe no banco não é
sobrescrito. Antes de gravar, confere cada arquivo contra o `MANIFEST.json`.
Fora do emulador, só roda se `RESTORE_CONFIRM_PROJECT` repetir o nome do
projeto. A conta do backup é só de leitura e não consegue recuperar; use uma
credencial temporária com escrita e apague-a depois.

Primeiro faça um ensaio, que confere os arquivos e não grava nada. Troque a
pasta pela data desejada.

```sh
docker run --rm --pull=never --user 65532:65532 --read-only --cap-drop=ALL \
  --mount type=bind,source=/var/backups/fluxo,target=/var/backups/fluxo,readonly \
  -e GCLOUD_PROJECT=fluxo-app-59174 -e RESTORE_CONFIRM_PROJECT=fluxo-app-59174 \
  fluxo-leads:latest node lib/backup/restore-cli.js /var/backups/fluxo/AAAA-MM-DDTHHMMSSZ --dry-run
```

A gravação real acrescenta a credencial temporária (`--mount` do arquivo e
`-e GOOGLE_APPLICATION_CREDENTIALS`) e retira o `--dry-run`. Produção é
sensível: só com confirmação do responsável.

Teste automatizado, no emulador: `npm run test:functions`.
