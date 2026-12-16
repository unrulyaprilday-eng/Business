window.rcLanguages = {
  zh: {
    ambiguous: "我找到了几个可能相关的问题。您想先问哪一个？",
    clarify: "请问具体遇到了什么问题？您也可以选择下面的问题。",
    disabled: "机器人接待已停用，发送消息将模拟转人工。",
    request: "转人工",
    examples: ["我刚充的钱怎么还没到", "充值", "怎么修改手机号"]
  },
  en: {
    welcome: "Hi! I can help with deposits, withdrawals, your account and promotions. You can ask for a live agent at any time.",
    fallback: "Sorry, I couldn't find an answer. Could you rephrase your question or ask for a live agent?",
    handoff: "I'm connecting you to a live agent. Please hold.",
    ambiguous: "I found a few related questions. Which one would you like to start with?",
    clarify: "What would you like to know? You can also pick a question below.",
    disabled: "The bot is offline. Send a message to connect to a live agent.",
    request: "Talk to an agent",
    examples: ["My deposit is missing", "Deposit", "Change my phone number"],
    misses: ["Why did I get a new location alert?", "I entered the wrong name for my deposit. What should I do?", "Hello?"],
    rows: [
      ["When will my deposit arrive?", ["Where is my deposit?"], "Check the estimated time and status under My Account → Deposit history. If the deposit is marked complete but your balance hasn't changed, give the order number to a live agent.", ["deposit", "top up"], ["arrive", "missing", "how long", "pending", "not received", "not credited", "hasn't arrived"]],
      ["How long does a withdrawal review take?", ["Where is my withdrawal?"], "Go to My Account → Withdrawal history for the status and estimated review time. If that time has passed, contact a live agent.", ["withdrawal", "cash out"], ["review", "pending", "how long", "arrive", "processing"]],
      ["How do I reset my password?", ["I can't log in"], "Select Forgot password on the sign-in page. Verify your account and set a new password. If verification fails, contact support. Never share your password or verification code.", ["password"], ["forgot", "reset", "recover", "lost"]],
      ["Where can I see my rewards?", ["Show my bonuses"], "Go to My Account → Promotions → Claim history. Some rewards must be claimed on the promotion page.", ["reward", "bonus", "promotion"], ["where", "view", "history", "see"]],
      ["Why is my deposit order closed?", [], "Create a new order on the deposit page. If you've already been charged, keep your receipt and contact support before paying again.", ["deposit", "top up"], ["closed", "expired"]],
      ["How can I check my balance history?", [], "Open My Account → Transactions and filter by date or transaction type.", ["balance", "transaction"], ["history", "changes", "details"]],
      ["Will I get a refund if my withdrawal fails?", [], "Check Withdrawal history for the reason and refund status. If the refund is overdue, give the order number to a live agent.", ["withdrawal", "cash out"], ["fail", "refund", "declined"]],
      ["How do I contact a live agent?", [], "Select the live agent option in the chat window and describe the issue once connected.", ["live agent", "support"], ["contact", "where", "reach"]]
    ]
  },
  pt: {
    welcome: "Olá! Posso ajudar com depósitos, saques, sua conta e promoções. Você pode pedir para falar com um atendente a qualquer momento.",
    fallback: "Desculpe, não encontrei uma resposta. Você pode reformular a pergunta ou falar com um atendente.",
    handoff: "Estou transferindo a conversa para um atendente. Aguarde um instante.",
    ambiguous: "Encontrei algumas perguntas relacionadas. Por qual você quer começar?",
    clarify: "Qual é a sua dúvida? Você também pode escolher uma das perguntas abaixo.",
    disabled: "O robô está desativado. Envie uma mensagem para falar com um atendente.",
    request: "Falar com atendente",
    examples: ["Meu depósito não caiu", "Depósito", "Como mudar meu celular?"],
    misses: ["Recebi um alerta de acesso de outro local. O que faço?", "Informei o nome errado no depósito. E agora?", "Olá?"],
    rows: [
      ["Quanto tempo demora para o depósito cair?", ["Cadê meu depósito?"], "Confira o prazo e o status em Minha conta → Histórico de depósitos. Se o depósito foi concluído e o saldo não mudou, informe o número do pedido a um atendente.", ["depósito", "depositei", "recarga"], ["cair", "não caiu", "demora", "quanto tempo", "pendente", "não chegou", "não recebi"]],
      ["Quanto tempo demora a análise do saque?", ["Cadê meu saque?"], "Confira o andamento e o prazo em Minha conta → Histórico de saques. Se o prazo já passou, fale com um atendente.", ["saque", "retirada"], ["análise", "demora", "quanto tempo", "pendente", "processando", "não caiu"]],
      ["Esqueci minha senha. Como faço para redefini-la?", ["Não consigo entrar"], "Na tela de login, selecione Esqueci minha senha. Verifique sua conta e crie uma nova senha. Se precisar de ajuda, fale com um atendente. Nunca compartilhe senhas ou códigos de verificação.", ["senha"], ["esqueci", "redefinir", "recuperar", "perdi"]],
      ["Onde vejo minhas recompensas?", ["Ver meus bônus"], "Acesse Minha conta → Promoções → Histórico de resgates. Algumas recompensas precisam ser resgatadas na página da promoção.", ["recompensa", "bônus", "promoção"], ["onde", "consultar", "histórico", "ver"]],
      ["Meu pedido de depósito expirou. O que faço?", [], "Crie outro pedido na página de depósito. Se já houve cobrança, guarde o comprovante e fale com um atendente antes de pagar novamente.", ["depósito", "recarga"], ["expirou", "encerrado"]],
      ["Como consultar o histórico do saldo?", [], "Acesse Minha conta → Extrato e filtre por data ou tipo de transação.", ["saldo", "extrato"], ["histórico", "consultar", "detalhes"]],
      ["Se o saque falhar, o dinheiro será devolvido?", [], "Confira o motivo e o status do estorno no histórico de saques. Se o prazo já passou, informe o número do pedido a um atendente.", ["saque", "retirada"], ["falh", "estorno", "devolvido", "recusado"]],
      ["Como entro em contato com um atendente?", [], "No chat, selecione a opção de falar com um atendente. Quando ele entrar, explique o que aconteceu.", ["atendente", "suporte"], ["contato", "onde", "contatar"]]
    ]
  }
};
