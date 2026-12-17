# Webhook do Fluxo no VPS

Modelos para um processo Node 24 atrás do Caddy. Antes de ativar o BRForms,
confirme a exportação diária com retenção de 14 dias, uma cópia fora do VPS,
a restauração de teste e o tratamento do TTL (ADR-0004). Mantenha SSH por
chave, atualizações automáticas e só as portas 22, 80 e 443 expostas.

1. Na máquina de build, execute `npm ci --prefix functions` e
   `npm run build --prefix functions`. Copie de `functions/` somente `lib/`,
   `package.json` e `package-lock.json` para `/opt/fluxo-leads/` no VPS.
   Com Node 24 instalado para todo o sistema, rode `npm ci --omit=dev` nessa
   pasta. Deixe o código sob controle do administrador, só para leitura pelo serviço.
2. No VPS, crie a conta e o arquivo de configuração a partir dos modelos.
   Execute uma única vez, na pasta dos modelos, como administrador.

   ```sh
   useradd --system --user-group --no-create-home --shell /usr/sbin/nologin fluxo-leads
   install -d -o root -g fluxo-leads -m 750 /etc/fluxo-leads
   install -o root -g root -m 600 leads.env.example /etc/fluxo-leads/leads.env
   ```

3. Edite o arquivo no VPS. Aponte `GOOGLE_APPLICATION_CREDENTIALS` para o
   arquivo externo da conta `leads-ingest` em `/etc/fluxo-leads/`, dono
   `fluxo-leads`, modo 600, somente com `roles/datastore.user`. Essa conta
   acessa todo o banco. Monitore seu uso e troque a credencial a cada 90 dias.
   Se a organização proibir a chave, interrompa a instalação.
   Preencha `BRFORMS_TOKEN_CURRENT` e `CONTACT_HMAC_KEY` com valores distintos
   de 32 bytes aleatórios em base64url sem padding. Informe os IDs de
   `ALLOWED_FORM_IDS` separados por vírgula. Deixe `ALERT_RECIPIENTS` e os
   campos do WhatsApp vazios até configurar a Meta. Campos de mapeamento,
   qualificação, donos, limites e rastreamento vazios usam os padrões de
   `config.ts` (inclusive `STORE_FBCLID=true`). Para JSON use aspas simples
   externas. A porta padrão é 8787.
4. Confira o caminho do Node em `ExecStart`. Instale a unidade com
   `install -m 644 fluxo-leads.service /etc/systemd/system/`, rode
   `systemctl daemon-reload` e `systemctl enable --now fluxo-leads`.
   Após mudanças no ambiente, rode `systemctl restart fluxo-leads`.
5. Aponte o DNS do subdomínio ao VPS. Mescle o exemplo com o Caddyfile atual,
   preservando os outros sites e substituindo `leads.example.com`. O Caddy
   emite o certificado automaticamente. O filtro global remove a URI também
   dos demais logs do logger padrão. Evite debug e outros logs da URL.
   Rode `caddy validate --config /etc/caddy/Caddyfile` antes de
   `systemctl reload caddy`.

## Teste sem gravar lead

Em Bash, ajuste o domínio e use o token por entrada oculta. O corpo inválido
deve retornar 400 com o token correto e 404 com token errado. A URL vai pela
entrada padrão do curl e fica fora do histórico e dos argumentos do processo.

```bash
set +x
read -rs -p 'Token do webhook: ' token
printf '\n'
printf 'url = "https://leads.example.com/brforms?token=%s"\n' "$token" |
  curl -q --config - --data '{}' --silent --output /dev/null --write-out '%{http_code}\n'
unset token
```

Confira os eventos JSON em `journalctl -u fluxo-leads` e verifique com um
token fictício que ele não aparece nos logs do proxy, inclusive em erros.
