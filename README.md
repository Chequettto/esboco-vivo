# Esboço Vivo 🎨

App que transforma esboços desenhados à mão em ilustrações digitais usando a API do Gemini (Google).

## Como rodar

### 1. Instalar dependências
```bash
npm install
```

### 2. Configurar sua chave de API
Copie o arquivo de exemplo e cole sua chave:
```bash
cp .env.example .env
```
Abra o `.env` e coloque sua chave do Google AI Studio (gerada em https://aistudio.google.com/apikey):
```
GEMINI_API_KEY=sua_chave_aqui
```

⚠️ **Nunca compartilhe seu arquivo `.env` nem cole sua chave em chats, prints ou repositórios públicos.**
Se você já expôs uma chave antes, revogue-a em aistudio.google.com/apikey e gere uma nova.

### 3. Rodar o servidor
```bash
npm start
```

### 4. Abrir o app
Acesse no navegador: **http://localhost:3000**

## Como usar
1. Desenhe direto no quadro branco (aba "Desenhar") ou envie a foto de um esboço (aba "Enviar foto")
2. Escolha um estilo de ilustração (aquarela, anime, cartoon, realista, pixel art, neon)
3. Clique em "Transformar em ilustração"
4. Compare o antes/depois e baixe o resultado

## Próximos passos sugeridos
- Sistema de créditos/paywall (X gerações grátis por dia, depois assinatura)
- Botão de compartilhamento formatado pro Instagram/TikTok
- Deploy em produção (Render, Railway ou Vercel + backend separado)
- Trocar a chave gratuita por uma paga quando o volume de uso crescer
