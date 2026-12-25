# AeroMira — Mira Celeste AR de Aviões, Helicópteros & Torre ATC

Aplicação web móvel (PWA) inspirada no **SatMira**, que transforma o celular em uma **mira celeste em tempo real para aviação** usando **Acelerômetro**, **Giroscópio**, **Bússola**, **GPS**, **Câmera AR**, **radar ADS-B ao vivo** e **rádio VHF ao vivo da Torre de Controle (ATC)**.

## Recursos Principais

- **Mira Celeste 3D sem Travamento no Zênite (AR)**: Mesma matriz de rotação 3D (`Rz(α) · Rx(β) · Ry(γ)`) do SatMira para apontar o celular para o céu (inclusive 90° acima da cabeça), com câmera traseira em Realidade Aumentada, setas de direção âmbar, travamento verde com bipe/vibração e radar polar 360°.
- **Aviões e Helicópteros em Tempo Real (ADS-B)**:
  - Integra feeds abertos **adsb.fi** + **adsb.lol** via proxy serverless (`/api/flights`), evitando bloqueios de CORS no navegador.
  - Diferencia visualmente **aviões** (ícone vetorial alinhado à trajetória 3D) e **helicópteros** (rotor animado em verde-esmeralda + filtro dedicado `Helicópteros`).
  - Extrapolação suave a **60 FPS** (*dead-reckoning* usando velocidade, proa e razão de subida/descida) com geometria **WGS-84** exata considerando a curvatura da Terra.
- **Ficha Completa da Aeronave**:
  - **Companhia Aérea / Operador** (LATAM, GOL, Azul, VOEPASS, Emirates, Air France, PM Águia, Helisul, etc.)
  - **Origem → Destino** (IATA/ICAO, cidade, aeroporto e barra de progresso da rota via `/api/flight-info` + `adsbdb.com`)
  - **Número do voo (Callsign/IATA)**, **Matrícula (ex: PR-MYM, PP-EPM)**, **ICAO24**, **Squawk** e **país de registro**
  - **Modelo completo** (ex: *Airbus A320neo*, *Boeing 737 MAX 8*, *Embraer E195-E2*, *Airbus H125 Esquilo*, *Leonardo AW139*, *Robinson R44*) e **foto real da aeronave** quando disponível.
- **Rádio da Torre ao Vivo (Piloto ↔ Controle ATC)**:
  - Sintoniza frequências VHF reais em tempo real no Brasil (`liveatc.com.br` — **Final Guarulhos GRU 129.750**, **Torre Campo de Marte Helicópteros 133.350**, **APP-SP VFR Helicópteros 129.500**, **HeliPark 131.325**, **APP-SP 132.100**, **Torre Viracopos 118.250**, **APP-Rio 119.000**, **Torre Confins / Pampulha**, **Centro Brasília**, **Centro Curitiba**) e internacionais (**JFK Tower**, **Haneda**, **Miami**).
  - Filtro de voz VHF (300–3400 Hz), analisador de espectro em tempo real e barra flutuante no HUD para ouvir a torre enquanto aponta a mira para o avião no céu.
  - Inclui também um **Modo Simulação** (tráfego aéreo + fonia VHF didática) para testar offline ou em horários de pouco movimento.

## Como Publicar e Usar no Celular

Os navegadores móveis (Android Chrome e iOS Safari) exigem **HTTPS** para GPS, Acelerômetro, Bússola e Câmera AR:

1. Faça deploy desta pasta na **Vercel** (os endpoints em `api/` sobem automaticamente como Serverless Functions sem configuração extra).
2. Abra o link no celular e toque em **"Adicionar à Tela Inicial"** para instalar como app (PWA).
3. Toque em **Sensores**, aceite o GPS/movimento e aponte para qualquer avião ou helicóptero passando no céu!
