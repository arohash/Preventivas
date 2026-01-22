
# 🚀 NetManager AI - Gestão de Ativos Corporativos

Sistema premium de inventário de rede com análise preditiva via Google Gemini 3.0. Projetado para rodar de forma estática no **GitHub Pages**.

## 🛠️ Tecnologias
- **Frontend**: React 19 + Tailwind CSS
- **Ícones**: Lucide React
- **IA**: Google Generative AI (Gemini 3 Flash)
- **Persistência**: Browser LocalStorage (Não precisa de backend)

## 📦 Como hospedar no GitHub
1. Crie um novo repositório no GitHub.
2. Suba todos os arquivos.
3. Vá em **Settings > Pages**.
4. Em **Build and deployment**, selecione **GitHub Actions**.
5. O sistema será publicado automaticamente ao detectar o arquivo de workflow (ou utilize `npm run build` e suba a pasta `dist`).

## 🔑 Configurando a IA (Gemini)
Para que as análises técnicas funcionem:
1. Obtenha sua chave em [ai.google.dev](https://ai.google.dev/).
2. No seu repositório GitHub, vá em **Settings > Secrets and variables > Actions**.
3. Crie um Secret chamado `VITE_API_KEY` e cole sua chave.
4. No código, o sistema busca `process.env.API_KEY` (configurado via ambiente de build).

## 📑 Funcionalidades
- **Importação XML**: Compatível com Advanced IP Scanner.
- **Histórico de Manutenção**: Registro detalhado de Problema vs Solução.
- **Métricas de Saúde**: Cálculo automático de % de consertos por máquina.
- **Acesso Remoto**: Atalhos rápidos para UltraVNC e protocolos VNC.

---
*Desenvolvido por Alexandre R Oliveira*
