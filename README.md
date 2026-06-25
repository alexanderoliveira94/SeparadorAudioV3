# Separador de Áudio em Camadas v2

Uma interface web premium construída com Flask para separação de áudio em stems (vocais, bateria, baixo e outros) utilizando o modelo de Inteligência Artificial **Meta Demucs**.

Este projeto fornece uma interface intuitiva para interagir com o Demucs localmente no Windows, permitindo selecionar arquivos e pastas de destino facilmente usando caixas de diálogo nativas do sistema.

## 🚀 Funcionalidades

- **Interface Web Moderna:** Painel para upload, processamento e reprodução individual dos canais de áudio.
- **Seleção Fácil de Arquivos:** Diálogos nativos do Windows para selecionar a música de entrada e a pasta de saída.
- **Processamento em Tempo Real:** Barra de progresso e logs do console exibidos na interface web.
- **Execução Oculta:** Opção de iniciar o servidor Flask em segundo plano (sem janela de terminal aberta).
- **Player Integrado:** Ouça e controle os stems gerados diretamente na página web.

## 📋 Pré-requisitos

Antes de iniciar, você precisará ter instalado em sua máquina:

1. **Python 3.8+** (Recomenda-se adicionar o Python ao PATH do sistema).
2. **FFmpeg** (Necessário para decodificar e codificar vários formatos de áudio).
   - [Guia de instalação do FFmpeg no Windows](https://github.com/BtbN/FFmpeg-Builds/releases) (baixe a versão essentials, descompacte e adicione a pasta `bin` ao seu PATH).

## 🔧 Instalação

1. Clone o repositório para a sua máquina:
   ```bash
   git clone <URL_DO_SEU_REPOSITORIO>
   cd NovoSeparadorAgy
   ```

2. Instale as dependências necessárias:
   ```bash
   pip install -r requirements.txt
   ```

   *Nota: A primeira execução do Demucs fará o download automático do modelo de IA selecionado (`htdemucs` por padrão).*

## 💻 Como Executar

O projeto possui atalhos de inicialização rápida para Windows na pasta raiz:

### Opção 1: Iniciar com o Terminal Visível (Recomendado para verificação)
Dê dois cliques no arquivo `Iniciar_Separador.bat`.
- Isso abrirá uma janela do prompt de comando iniciando o servidor Flask.
- O navegador abrirá automaticamente em `http://localhost:<porta_livre>`.
- Para fechar o aplicativo, basta fechar a janela do terminal ou pressionar `Ctrl+C`.

### Opção 2: Iniciar Sem Janela (Modo Silencioso)
Dê dois cliques no arquivo `Iniciar_Sem_Janela.vbs`.
- O servidor Flask rodará em segundo plano, sem nenhuma janela preta aberta.
- O navegador será aberto automaticamente.
- Para fechar o servidor Flask neste modo, você pode clicar no botão **Desligar Servidor** na própria página web ou encerrar o processo Python pelo Gerenciador de Tarefas.

---

## 🛠️ Tecnologias Utilizadas

- **Backend:** Python & Flask
- **Machine Learning:** Meta Demucs, PyTorch
- **Frontend:** HTML5, CSS3, JavaScript (Vanilla)
