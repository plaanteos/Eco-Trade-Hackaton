
  # Sesión de Reciclaje EcoTrade

  This is a code bundle for Sesión de Reciclaje EcoTrade. The original project is available at https://www.figma.com/design/yF42bZIqTx7uKXpHursg6Y/Sesi%C3%B3n-de-Reciclaje-EcoTrade.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.

  ## Technical documentation

  Trust score model and antifraud architecture:

  - `guidelines/TrustScore-Antifraude.md`

  ## Aprobación por TrustScore

  Al confirmar la recepción presencial y los pesos desde la revisión del operador,
  se recalcula el TrustScore. Con al menos 90 % y sin señales críticas fallidas,
  se emite el recibo en Solana y se completa la sesión. De lo contrario queda
  pendiente para revisión manual. La emisión sigue requiriendo un operador
  autenticado y una configuración funcional de Solana.
  