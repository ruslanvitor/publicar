const storageKey = "clienthub-clientes";
let clientes = JSON.parse(localStorage.getItem(storageKey) || "[]");
let clienteEditando = null;

const elements = {
    dashboardView: document.getElementById("dashboardView"),
    listView: document.getElementById("listView"),
    pageTitle: document.getElementById("pageTitle"),
    totalClients: document.getElementById("totalClients"),
    activeClients: document.getElementById("activeClients"),
    emailClients: document.getElementById("emailClients"),
    recentClients: document.getElementById("recentClients"),
    clientsTable: document.getElementById("clientsTable"),
    searchInput: document.getElementById("searchInput"),
    statusFilter: document.getElementById("statusFilter"),
    dialog: document.getElementById("clientDialog"),
    form: document.getElementById("clientForm"),
    dialogTitle: document.getElementById("dialogTitle"),
    nameInput: document.getElementById("nameInput"),
    phoneInput: document.getElementById("phoneInput"),
    emailInput: document.getElementById("emailInput"),
    statusInput: document.getElementById("statusInput")
};

function salvar() {
    localStorage.setItem(storageKey, JSON.stringify(clientes));
}

function escaparHtml(valor) {
    const span = document.createElement("span");
    span.textContent = valor || "";
    return span.innerHTML;
}

function obterIniciais(nome) {
    return nome
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(parte => parte[0])
        .join("")
        .toUpperCase();
}

function atualizarPainel() {
    elements.totalClients.textContent = clientes.length;
    elements.activeClients.textContent = clientes.filter(cliente => cliente.status === "Ativo").length;
    elements.emailClients.textContent = clientes.filter(cliente => cliente.email).length;

    if (clientes.length === 0) {
        elements.recentClients.innerHTML = '<div class="empty-state">Nenhum cliente cadastrado.</div>';
        return;
    }

    elements.recentClients.innerHTML = [...clientes]
        .reverse()
        .slice(0, 5)
        .map(cliente => `
            <div class="recent-item">
                <div class="avatar">${escaparHtml(obterIniciais(cliente.nome))}</div>
                <div class="client-info">
                    <strong>${escaparHtml(cliente.nome)}</strong>
                    <span>#${cliente.id} - ${escaparHtml(cliente.email || "Email não informado")}</span>
                </div>
            </div>
        `)
        .join("");
}

function renderizarTabela() {
    const termo = elements.searchInput.value.trim().toLowerCase();
    const status = elements.statusFilter.value;

    const filtrados = clientes.filter(cliente => {
        const texto = `${cliente.id} ${cliente.nome} ${cliente.email} ${cliente.telefone}`.toLowerCase();
        const correspondeTexto = texto.includes(termo);
        const correspondeStatus = status === "todos" || cliente.status === status;
        return correspondeTexto && correspondeStatus;
    });

    if (filtrados.length === 0) {
        elements.clientsTable.innerHTML = `
            <tr>
                <td colspan="4"><div class="empty-state">Nenhum cliente encontrado.</div></td>
            </tr>
        `;
        return;
    }

    elements.clientsTable.innerHTML = filtrados
        .map(cliente => `
            <tr>
                <td>
                    <div style="display:flex;align-items:center">
                        <div class="avatar">${escaparHtml(obterIniciais(cliente.nome))}</div>
                        <div class="client-info">
                            <strong>${escaparHtml(cliente.nome)}</strong>
                            <span>Cliente #${cliente.id}</span>
                        </div>
                    </div>
                </td>
                <td>
                    ${escaparHtml(cliente.email || "Sem email")}<br>
                    <span style="color:#6b7280">${escaparHtml(cliente.telefone || "Sem telefone")}</span>
                </td>
                <td><span class="status ${cliente.status.toLowerCase()}">${cliente.status}</span></td>
                <td>
                    <div class="actions">
                        <button class="action-button" data-action="edit" data-id="${cliente.id}" title="Editar" aria-label="Editar">&#9998;</button>
                        <button class="action-button delete" data-action="delete" data-id="${cliente.id}" title="Excluir" aria-label="Excluir">&#128465;</button>
                    </div>
                </td>
            </tr>
        `)
        .join("");
}

function atualizar() {
    salvar();
    atualizarPainel();
    renderizarTabela();
}

function trocarView(view) {
    elements.dashboardView.classList.remove("active");
    elements.listView.classList.remove("active");
    document.querySelectorAll(".menu-item").forEach(item => item.classList.remove("active"));

    if (view === "list") {
        elements.listView.classList.add("active");
        elements.pageTitle.textContent = "Lista de clientes";
        document.querySelector('[data-view="list"]').classList.add("active");
    } else {
        elements.dashboardView.classList.add("active");
        elements.pageTitle.textContent = "Visão geral";
        document.querySelector('[data-view="dashboard"]').classList.add("active");
    }
}

function abrirFormulario(cliente = null) {
    clienteEditando = cliente;
    elements.dialogTitle.textContent = cliente ? "Editar cliente" : "Cadastrar cliente";
    elements.nameInput.value = cliente?.nome || "";
    elements.phoneInput.value = cliente?.telefone || "";
    elements.emailInput.value = cliente?.email || "";
    elements.statusInput.value = cliente?.status || "Ativo";
    elements.dialog.showModal();
    elements.nameInput.focus();
}

function fecharFormulario() {
    elements.dialog.close();
    elements.form.reset();
    clienteEditando = null;
}

document.querySelectorAll("[data-view]").forEach(botao => {
    botao.addEventListener("click", () => trocarView(botao.dataset.view));
});

document.querySelectorAll('[data-action="add"]').forEach(botao => {
    botao.addEventListener("click", () => abrirFormulario());
});

document.getElementById("addClientButton").addEventListener("click", () => abrirFormulario());
document.getElementById("closeDialog").addEventListener("click", fecharFormulario);
document.getElementById("cancelDialog").addEventListener("click", fecharFormulario);

elements.form.addEventListener("submit", event => {
    event.preventDefault();

    const dados = {
        nome: elements.nameInput.value.trim(),
        telefone: elements.phoneInput.value.trim(),
        email: elements.emailInput.value.trim(),
        status: elements.statusInput.value
    };

    if (!dados.nome) {
        elements.nameInput.focus();
        return;
    }

    if (clienteEditando) {
        Object.assign(clienteEditando, dados);
    } else {
        const novoId = clientes.length ? Math.max(...clientes.map(cliente => cliente.id)) + 1 : 1;
        clientes.push({ id: novoId, ...dados });
    }

    fecharFormulario();
    atualizar();
});

elements.clientsTable.addEventListener("click", event => {
    const botao = event.target.closest("[data-action]");
    if (!botao) return;

    const id = Number(botao.dataset.id);
    const cliente = clientes.find(item => item.id === id);
    if (!cliente) return;

    if (botao.dataset.action === "edit") {
        abrirFormulario(cliente);
    }

    if (botao.dataset.action === "delete") {
        if (confirm(`Excluir o cliente "${cliente.nome}"?`)) {
            clientes = clientes.filter(item => item.id !== id);
            atualizar();
        }
    }
});

elements.searchInput.addEventListener("input", renderizarTabela);
elements.statusFilter.addEventListener("change", renderizarTabela);

document.getElementById("logoutButton").addEventListener("click", () => {
    if (confirm("Deseja sair do painel?")) {
        document.body.innerHTML = `
            <main style="min-height:100vh;display:grid;place-items:center;text-align:center;background:#f4f6f8">
                <div>
                    <h1>Painel encerrado</h1>
                    <p>Atualize a página para entrar novamente.</p>
                </div>
            </main>
        `;
    }
});

atualizar();
