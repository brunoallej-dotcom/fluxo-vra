# Receber leads pelo Docker Swarm

Use o terminal Bash do VPS como administrador, no nó gerente. Execute um
bloco por vez. **Pare se algum comando falhar.** Não reinicie o Docker, não
edite o Traefik e não altere outros stacks, redes, portas ou certificados.

O VPS da Hostinger já tem Ubuntu 22.04, 8 GB de memória, Docker Swarm e
Traefik nas portas 80 e 443. O registro A de `leads.somosvra.com.br` aponta
para o VPS. O Fluxo usa a rede existente `automacaotrafegopagoredeinterna`,
a entrada `websecure` e o emissor `letsencryptresolver`. Só o caminho
`/brforms` desse domínio vai para o serviço. A porta 8787 fica interna.

## 1. Conferir os logs antes de usar um token

Este comando só consulta a configuração. Não compartilhe a saída.

```sh
docker service inspect traefik_traefik --format '{{json .Spec.TaskTemplate.ContainerSpec.Args}}'
```

Procure por `accesslog`, inclusive com maiúsculas. Se aparecer `--accesslog`,
`--accesslog=true` ou opções de arquivo e campos, confirme com o responsável
se a URL registrada inclui a parte após `?`. O token do BRForms vai nessa
parte. A ausência da opção nos argumentos não descarta configuração por
arquivo ou variável. **Não use o token real enquanto houver dúvida.**
Confira também os logs de erro e eventuais coletores usando apenas o marcador
fictício do passo 5. Se ele aparecer, pare e avise o administrador.

Confira se o nome `fluxo-leads` está livre para a primeira instalação.

```sh
docker stack ls
```

A imagem será local. Se houver mais de um nó ativo apto a executar o
serviço, pare e combine a distribuição da imagem antes de implantar.

```sh
docker node ls
```

## 2. Baixar e construir a imagem

Use uma pasta nova. O comando baixa o repositório público.
Rode `umask 022` antes do clone. Se a pasta já foi clonada com permissões
restritas, rode `chmod -R go+rX functions` antes do build.

```sh
umask 022
git clone https://github.com/brunoallej-dotcom/fluxo-vra.git
```

```sh
cd fluxo-vra
```

Confira se a versão contém o Dockerfile, a lista de exclusões do build
e o stack. Se algum arquivo estiver ausente, pare aqui.

```sh
ls -l deploy/vps/Dockerfile functions/.dockerignore deploy/vps/stack.yml
```

```sh
docker build -f deploy/vps/Dockerfile -t fluxo-leads:latest functions/
```

Valide o stack sem criar serviços. Confira a rede externa, uma réplica e a
ausência de portas publicadas.

```sh
docker stack config -c deploy/vps/stack.yml
```

## 3. Criar os dois segredos

Use uma pasta temporária privada fora do repositório. Guarde os valores
necessários para rotação em um gerenciador de senhas. Não cole segredos em
comandos, no chat ou no repositório.

```sh
install -d -m 700 /root/fluxo-importacao
```

```sh
install -m 600 deploy/vps/leads.env.example /root/fluxo-importacao/variaveis
```

```sh
nano /root/fluxo-importacao/variaveis
```

Preencha `BRFORMS_TOKEN_CURRENT` e `CONTACT_HMAC_KEY` com dois valores
distintos, cada um com 32 bytes aleatórios em base64url sem preenchimento.
Informe em `ALLOWED_FORM_IDS` os IDs separados por vírgulas. Deixe os
destinatários e o WhatsApp vazios até configurar a Meta. O stack já define
a porta, o endereço de escuta e o caminho da credencial. Para manter os
padrões de mapeamento, donos, limites e rastreamento, deixe esses campos
vazios. O padrão de `STORE_FBCLID` é `true`.

Use uma linha por variável, no formato `NOME=valor`. Espaços, aspas e
comentários depois do sinal de igual fazem parte do valor. Para JSON,
mantenha as aspas internas e dispense as externas. Salve com Ctrl+O,
Enter e Ctrl+X.

Transfira por SFTP o JSON da conta de serviço `leads-ingest`, com somente
`roles/datastore.user`, para `/root/fluxo-importacao/ingest.json`. Se a
organização bloquear a criação da chave, pare. Restrinja a leitura do arquivo.

```sh
chmod 600 /root/fluxo-importacao/ingest.json
```

Crie os dois segredos. Se um nome já existir, pare e confirme a origem.
Não exclua segredos existentes para liberar nomes.

```sh
docker secret create leads_env /root/fluxo-importacao/variaveis
```

```sh
docker secret create leads_sa_key /root/fluxo-importacao/ingest.json
```

Confirme que os dois nomes aparecem.

```sh
docker secret ls
```

Após confirmar a criação, apague os dois arquivos-fonte do VPS.

```sh
rm -- /root/fluxo-importacao/variaveis /root/fluxo-importacao/ingest.json
```

**Apague também do PC a chave baixada**, inclusive da lixeira e das cópias
de transferência. A credencial de leitura do backup é separada. Programe a
rotação da chave de ingestão e do token a cada 90 dias.

## 4. Instalar somente o stack do Fluxo

Antes de receber dados, siga o [guia de backup](backup/README.md). Confirme
a cópia externa, a restauração de teste e o tratamento dos dados vencidos.

```sh
docker stack deploy --resolve-image never -c deploy/vps/stack.yml fluxo-leads
```

```sh
docker stack services fluxo-leads
```

Aguarde `1/1` em réplicas, sem porta publicada. Se houver aviso de opção
ignorada pelo Swarm, confira as proteções efetivas com o administrador antes
de ativar o BRForms.

O stack atual lê o segredo `leads_env2` (configuração com o WhatsApp), montado
como `leads_env`. Segredos do Swarm não mudam: para trocar token ou
destinatários, crie `leads_env3` e atualize o `source` no stack. Numa
instalação nova, crie o segredo já com o nome `leads_env2`.

## 5. Testar sem cadastrar lead

O token fictício deve retornar 404. Confira com o administrador se
`verificacao-fluxo-sem-segredo` ficou fora dos logs do Traefik e coletores.

```sh
curl -q -sS -o /dev/null -w '%{http_code}\n' --data '{}' 'https://leads.somosvra.com.br/brforms?token=verificacao-fluxo-sem-segredo'
```

Com os logs verificados, desative o rastreamento do terminal e digite o
token quando solicitado. O valor não aparece na tela nem no histórico.

```bash
set +x
```

```bash
read -s -r -p 'Token do webhook: ' token
```

O curl recebe a URL pela entrada padrão. Espere **400**. O corpo vazio de
dados é inválido e não gera lead. Um 404 indica falha na rota ou no token.

```bash
printf 'url = "https://leads.somosvra.com.br/brforms?token=%s"\n' "$token" | curl -q --config - --data '{}' --silent --output /dev/null --write-out '%{http_code}\n'
```

```bash
unset token
```

Veja somente os eventos recentes do Fluxo. Procure `rejected:token` e
`rejected:payload`.

```sh
docker service logs --tail 30 fluxo-leads_leads
```

## 6. Atualizar

Na pasta do repositório, baixe a atualização aprovada.

```sh
git pull --ff-only
```

Use uma etiqueta inédita a cada atualização. Aqui o exemplo é `v2`.

```sh
docker build -f deploy/vps/Dockerfile -t fluxo-leads:v2 functions/
```

```sh
docker service update --no-resolve-image --image fluxo-leads:v2 fluxo-leads_leads
```

Repita a conferência de réplicas e o teste. Depois de validar, atualize a
etiqueta local usada pelo backup e pela próxima implantação do stack.

```sh
docker image tag fluxo-leads:v2 fluxo-leads:latest
```

## 7. Remover

O comando abaixo interrompe o recebimento e remove somente o stack do Fluxo.
Preserva a rede externa, os segredos e os backups. O timer de backup continua
ativo até ser desativado separadamente.

```sh
docker stack rm fluxo-leads
```
