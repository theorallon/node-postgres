const { Client } = require('pg');
require('dotenv').config();


const client = new Client({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME
});


function validarCliente(nome, email) {
  const erros = [];

  if (!nome || nome.trim().length < 3) {
    erros.push('Nome inválido');
  }

  if (!email || !email.includes('@')) {
    erros.push('Email inválido');
  }

  return erros;
}

function validarProduto(nome, preco) {
  const erros = [];

  if (!nome || nome.trim() === '') erros.push('Nome inválido');
  if (!preco || preco <= 0) erros.push('Preço inválido');

  return erros;
}


async function adicionarCliente(nome, email, telefone = '') {
  const erros = validarCliente(nome, email);
  if (erros.length) {
    erros.forEach(e => console.error('❌', e));
    return;
  }

  await client.query(
    'INSERT INTO clientes (nome, email, telefone) VALUES ($1,$2,$3)',
    [nome, email, telefone]
  );

  console.log(`✅ Cliente "${nome}" cadastrado`);
}

async function listarClientes() {
  const res = await client.query(
    'SELECT id, nome, email, telefone FROM clientes ORDER BY nome'
  );

  console.log('\n📋 CLIENTES');
  console.log('='.repeat(60));

  res.rows.forEach(c =>
    console.log(`[${c.id}] ${c.nome} | ${c.email} | ${c.telefone || '-'}`)
  );
}

async function buscarCliente(termo) {
  const res = await client.query(
    `SELECT id, nome, email FROM clientes
     WHERE nome ILIKE $1 OR email ILIKE $1`,
    [`%${termo}%`]
  );

  console.log('\n🔍 BUSCA DE CLIENTES');
  res.rows.forEach(c =>
    console.log(`[${c.id}] ${c.nome} | ${c.email}`)
  );
}

async function excluirCliente(clienteId) {
  const pedidos = await client.query(
    'SELECT id FROM pedidos WHERE cliente_id = $1',
    [clienteId]
  );

  if (pedidos.rows.length > 0) {
    console.log('❌ Cliente possui pedidos');
    return;
  }

  await client.query('DELETE FROM clientes WHERE id = $1', [clienteId]);
  console.log('✅ Cliente excluído');
}


async function adicionarProduto(nome, preco, estoque = 0) {
  const erros = validarProduto(nome, preco);
  if (erros.length) {
    erros.forEach(e => console.error('❌', e));
    return;
  }

  await client.query(
    'INSERT INTO produtos (nome, preco, estoque) VALUES ($1,$2,$3)',
    [nome, preco, estoque]
  );

  console.log(`✅ Produto "${nome}" cadastrado`);
}

async function listarProdutos() {
  const res = await client.query(
    'SELECT id, nome, preco, estoque FROM produtos ORDER BY nome'
  );

  console.log('\n📦 PRODUTOS');
  console.log('='.repeat(60));

  let total = 0;

  res.rows.forEach(p => {
    total += p.preco * p.estoque;
    console.log(
      `[${p.id}] ${p.nome} | R$ ${p.preco.toFixed(2)} | Estoque: ${p.estoque}`
    );
  });

  console.log(`Valor total em estoque: R$ ${total.toFixed(2)}`);
}

async function atualizarEstoque(produtoId, quantidade) {
  await client.query(
    'UPDATE produtos SET estoque = $1 WHERE id = $2',
    [quantidade, produtoId]
  );

  console.log('✅ Estoque atualizado');
}


async function criarPedido(clienteId, produtoIds) {
  const produtos = await client.query(
    'SELECT id, preco FROM produtos WHERE id = ANY($1)',
    [produtoIds]
  );

  const total = produtos.rows.reduce((s, p) => s + Number(p.preco), 0);

  const pedido = await client.query(
    'INSERT INTO pedidos (cliente_id, valor_total) VALUES ($1,$2) RETURNING id',
    [clienteId, total]
  );

  for (const p of produtoIds) {
    await client.query(
      'INSERT INTO pedido_produtos (pedido_id, produto_id) VALUES ($1,$2)',
      [pedido.rows[0].id, p]
    );
  }

  console.log(`✅ Pedido criado (ID ${pedido.rows[0].id})`);
}


async function relatorioVendas() {
  const res = await client.query(`
    SELECT c.nome, SUM(p.valor_total) total
    FROM pedidos p
    JOIN clientes c ON c.id = p.cliente_id
    GROUP BY c.nome
  `);

  console.log('\n📊 RELATÓRIO DE VENDAS');
  console.log('='.repeat(60));

  res.rows.forEach(r =>
    console.log(`${r.nome} → R$ ${Number(r.total).toFixed(2)}`)
  );
}

async function main() {
  try {
    await client.connect();
    console.log('🏪 SISTEMA DE LOJA\n');

    await adicionarCliente('Déric Martins', 'martins@email.com', '11999999999');
    await adicionarCliente('Maria Santos', 'maria@email.com', '11988888888');

    await listarClientes();
    await buscarCliente('maria');

    await adicionarProduto('Notebook Dell', 3500, 5);
    await adicionarProduto('Mouse Logitech', 80, 25);

    await listarProdutos();

    await criarPedido(1, [1, 2]);

    await relatorioVendas();

    await atualizarEstoque(1, 3);
  } catch (e) {
    console.error('❌ Erro geral:', e.message);
  } finally {
    await client.end();
    console.log('\n✅ Sistema finalizado');
  }
}


main();
