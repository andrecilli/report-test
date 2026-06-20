/**
 * Dados fixos do contrato Sebrae.
 * Estes valores são iguais para TODOS os relatórios e não devem ser editáveis pelo PM.
 * ⚠️ Conferir cada valor contra o contrato antes de gerar relatórios reais.
 */
export const SEBRAE_FIXED = {
  clienteNome: 'Projeto Sebrae - SC',
  fornecedor:
    'JUST A LITTLE DATA ESTRATEGIA, COLETA E PROCESSAMENTO DE DADOS LTDA.',
  representante: 'Denys Fehr',
  fiscal: 'Frank Urban',
  numContrato: '000870/23',
  vigencia: '12/10/2026',
  modalidade: 'Dados e Tecnologia',
  cnpj: '30.964.575/0001-95',
  endereco: 'Rua Iguatemi, 236 - Itaim Bibi, CEP: 01451-010, SP - BRASIL',
  site: 'www.just.bi',
  objetoContrato: `O objeto da presente licitação é a Contratação de empresa especializada para a prestação de serviços vinculados ao Portal do Sebrae SC visando a ampliação dos serviços (a) LOTE 1: projeto, desenvolvimento, validação e manutenção evolutiva, bem como sustentação em nuvem, de uma arquitetura de sistemas informação do PORTAL e plataformas vinculadas a ele; (b) LOTE 2: produção e curadoria de conteúdo vinculado ao PORTAL; e, (c) LOTE 3: operação da central integrada de atendimento online vinculado ao PORTAL que permita ao cliente externo experimentar uma jornada integrada e fluida para uso ou consumo dos produtos e serviços via plataformas digitais do SEBRAE/SC.`,
  sobreJust: `A Just a Little Data é uma empresa especializada em estratégia, coleta e processamento de dados, comprometida com a excelência na entrega de soluções digitais para o Portal Sebrae/SC. Nossa atuação é orientada por metodologias ágeis, qualidade técnica e alinhamento contínuo com os stakeholders do contrato.`,
} as const;

/** Rodapé padrão exibido em todas as páginas do .docx. */
export const FOOTER_LINE_1 = `JUST A LITTLE DATA  I  CNPJ: ${SEBRAE_FIXED.cnpj}  I  ${SEBRAE_FIXED.endereco}`;
export const FOOTER_LINE_2 = SEBRAE_FIXED.site;

/** Identidade visual da marca (também espelhada no globals.css via @theme). */
export const BRAND = {
  dark: '1A1A2E', // sem '#' — formato usado pela lib docx
  accent: 'E63946',
  border: 'E5E5E5',
} as const;
