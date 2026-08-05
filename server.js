require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Limite diário de gerações gratuitas por visitante (modelo freemium)
const LIMITE_DIARIO_GRATIS = Number(process.env.LIMITE_DIARIO_GRATIS) || 5;
const TAMANHO_MAX_IMAGEM_MB = 8;

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ESTILOS = {
  aquarela: 'ilustração digital em estilo aquarela, cores suaves e traços fluidos',
  anime: 'ilustração digital em estilo anime/mangá, traços limpos e cores vibrantes',
  cartoon: 'ilustração digital em estilo cartoon moderno, cores chapadas e contornos grossos',
  realista: 'ilustração digital semirrealista, sombreamento suave e detalhado',
  pixel: 'ilustração em pixel art, estilo retrô de videogame 16-bit',
  neon: 'ilustração digital estilo cyberpunk/neon, cores vibrantes e contraste alto'
};

// ---- Controle simples de cota diária por IP (em memória) ----
const usoPorIp = new Map(); // ip -> { contagem, resetEm }

function obterIp(req) {
  const xf = req.headers['x-forwarded-for'];
  return (xf ? xf.split(',')[0].trim() : null) || req.socket.remoteAddress || 'desconhecido';
}

function proximaMeiaNoite() {
  const agora = new Date();
  const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
  return meiaNoite.getTime();
}

function checarCota(ip) {
  const agora = Date.now();
  let registro = usoPorIp.get(ip);
  if (!registro || agora > registro.resetEm) {
    registro = { contagem: 0, resetEm: proximaMeiaNoite() };
  }
  return registro;
}

// Endpoint pro frontend saber quantas gerações restam antes de tentar
app.get('/api/cota', (req, res) => {
  const ip = obterIp(req);
  const registro = checarCota(ip);
  res.json({
    restantes: Math.max(0, LIMITE_DIARIO_GRATIS - registro.contagem),
    limite: LIMITE_DIARIO_GRATIS
  });
});

app.post('/api/gerar-ilustracao', async (req, res) => {
  const ip = obterIp(req);

  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ erro: 'Chave da API não configurada no servidor (.env)' });
    }

    // ---- Checagem de cota diária ----
    const registro = checarCota(ip);
    if (registro.contagem >= LIMITE_DIARIO_GRATIS) {
      return res.status(429).json({
        erro: `Você atingiu o limite de ${LIMITE_DIARIO_GRATIS} ilustrações gratuitas hoje. Volte amanhã ou assine o plano ilimitado.`,
        restantes: 0
      });
    }

    const { imagemBase64, mimeType, estilo } = req.body;

    // ---- Validações de entrada ----
    if (!imagemBase64 || typeof imagemBase64 !== 'string') {
      return res.status(400).json({ erro: 'Nenhuma imagem de esboço foi enviada' });
    }
    if (mimeType && !/^image\/(png|jpe?g|webp)$/i.test(mimeType)) {
      return res.status(400).json({ erro: 'Formato de imagem não suportado. Use PNG, JPG ou WEBP.' });
    }
    const tamanhoAproxMB = (imagemBase64.length * 0.75) / (1024 * 1024);
    if (tamanhoAproxMB > TAMANHO_MAX_IMAGEM_MB) {
      return res.status(413).json({ erro: `Imagem muito grande. O limite é ${TAMANHO_MAX_IMAGEM_MB}MB.` });
    }

    const descricaoEstilo = ESTILOS[estilo] || ESTILOS.aquarela;

    // ---- Timeout de segurança pra chamada externa ----
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    let response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: `Transforme este esboço desenhado à mão em uma ${descricaoEstilo}. ` +
                        `Mantenha fielmente a composição, as proporções e os elementos originais do desenho. ` +
                        `Não adicione texto nem marca d'água.`
                },
                {
                  inline_data: {
                    mime_type: mimeType || 'image/png',
                    data: imagemBase64
                  }
                }
              ]
            }]
          })
        }
      );
    } catch (fetchErr) {
      if (fetchErr.name === 'AbortError') {
        return res.status(504).json({ erro: 'A API demorou demais pra responder. Tente novamente.' });
      }
      throw fetchErr;
    } finally {
      clearTimeout(timeoutId);
    }

    const data = await response.json();

    if (!response.ok) {
      console.error('Erro da API Gemini:', data);
      const msg = response.status === 429
        ? 'A cota gratuita do Gemini foi atingida no momento. Tente novamente em instantes.'
        : (data?.error?.message || 'Erro ao chamar a API do Gemini');
      return res.status(response.status).json({ erro: msg });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find(p => p.inline_data || p.inlineData);
    const inline = imagePart?.inline_data || imagePart?.inlineData;

    if (!inline) {
      return res.status(502).json({ erro: 'A API não retornou uma imagem. Tente novamente com outro estilo.' });
    }

    // Só consome cota se a geração realmente deu certo
    registro.contagem += 1;
    usoPorIp.set(ip, registro);

    res.json({
      imagemBase64: inline.data,
      mimeType: inline.mime_type || inline.mimeType || 'image/png',
      restantes: Math.max(0, LIMITE_DIARIO_GRATIS - registro.contagem)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Falha interna ao gerar a ilustração' });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Esboço Vivo rodando em http://localhost:${PORT}`);
  console.log(`ℹ️  Limite gratuito: ${LIMITE_DIARIO_GRATIS} gerações/dia por visitante`);
  if (!GEMINI_API_KEY) {
    console.warn('⚠️  GEMINI_API_KEY não encontrada — crie um arquivo .env baseado no .env.example');
  }
});
