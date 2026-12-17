# Backup do Firestore

Modelos para o VPS: ajuste usuário e caminho em `fluxo-backup.service`, compile as functions e instale o serviço e o timer no systemd. Crie `/etc/fluxo-leads/backup.env` com acesso restrito a partir do exemplo, informe `BACKUP_DIR` e configure a credencial padrão com permissão de leitura. Omita `BACKUP_COLLECTIONS` para usar as coleções padrão e `BACKUP_KEEP_DAYS` para reter 14 dias. Ative o timer; ele executa diariamente às 03:30 no horário local e recupera execuções perdidas. Proteja o diretório de backup e teste a restauração regularmente.
