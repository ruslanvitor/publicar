const storageKey = "clienthub-clientes";
const migrationMarkerKey = `${storageKey}-supabase-migrated`;
const deviceIdKey = `${storageKey}-device-id`;
const sessionStorageKey = "clienthub-supabase-session";
const config = window.SUPABASE_CONFIG || {};
const supabaseUrl = String(config.url || "").trim().replace(/\/+$/, "");
const supabaseApiKey = String(config.apiKey || "").trim();

function chavePublicaValida(chave) {
    if (chave.startsWith("sb_publishable_")) {
        return true;
    }

    const segmento = chave.split(".")[1];
    if (!segmento) {
        return false;
    }

    try {
        const base64 = segmento.replace(/-/g, "+").replace(/_/g, "/");
        const preenchido = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
        return JSON.parse(atob(preenchido)).role === "anon";
    } catch {
        return false;
    }
}

const nuvemConfigurada = supabaseUrl.startsWith("https://") &&
    !supabaseUrl.includes("SEU_PROJETO") &&
    chavePublicaValida(supabaseApiKey);

let erroLeituraLocal = null;
let clientes = carregarClientesLocais();
let sessao = carregarSessao();
let editorAutorizado = false;
let clienteEditando = null;
let dadosProntos = false;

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
    statusInput: document.getElementById("statusInput"),
    connectionNotice: document.getElementById("connectionNotice"),
    authButton: document.getElementById("authButton"),
    authDialog: document.getElementById("authDialog"),
    authForm: document.getElementById("authForm"),
    loginEmail: document.getElementById("loginEmail"),
    loginPassword: document.getElementById("loginPassword"),
    authError: document.getElementById("authError")
};

function carregarSessao() {
    try {
        const dados = JSON.parse(localStorage.getItem(sessionStorageKey) || "null");
        return dados && dados.access_token && dados.refresh_token ? dados : null;
    } catch (error) {
        console.error("Não foi possível ler a sessão salva.", error);
        return null;
    }
}

function carregarClientesLocais() {
    try {
        const dados = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(dados) ? dados : [];
    } catch (error) {
        erroLeituraLocal = error;
        console.error("Não foi possível ler os clientes locais.", error);
        return [];
    }
}

function salvarLocalmente() {
    localStorage.setItem(storageKey, JSON.stringify(clientes));
}

function mostrarAviso(mensagem, tipo = "") {
    elements.connectionNotice.textContent = mensagem;
    elements.connectionNotice.className = `connection-notice ${tipo}`.trim();
}

function definirPronto(pronto) {
    dadosProntos = pronto;
    elements.authButton.disabled = !pronto || !nuvemConfigurada;
    document.querySelectorAll("#addClientButton, [data-action='add']").forEach(botao => {
        botao.disabled = !pronto || (nuvemConfigurada && !editorAutorizado);
    });
}

function atualizarControlesAcesso() {
    const podeAlterar = !nuvemConfigurada || editorAutorizado;
    elements.authButton.hidden = !nuvemConfigurada;
    elements.authButton.textContent = sessao ? "Sair" : "Entrar para editar";
    document.getElementById("addClientButton").hidden = !podeAlterar;
    document.querySelectorAll("[data-action='add']").forEach(botao => {
        botao.hidden = !podeAlterar;
    });
    definirPronto(dadosProntos);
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

    const recentes = nuvemConfigurada ? clientes.slice(0, 5) : [...clientes].reverse().slice(0, 5);
    elements.recentClients.innerHTML = recentes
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

    const somenteLeitura = nuvemConfigurada && !editorAutorizado;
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
                <td><span class="status ${cliente.status.toLowerCase()}">${escaparHtml(cliente.status)}</span></td>
                <td>
                    <div class="actions">
                        ${somenteLeitura
                            ? '<span class="read-only-label">Somente leitura</span>'
                            : `
                                <button class="action-button" data-action="edit" data-id="${cliente.id}" title="Editar" aria-label="Editar">&#9998;</button>
                                <button class="action-button delete" data-action="delete" data-id="${cliente.id}" title="Excluir" aria-label="Excluir">&#128465;</button>
                            `}
                    </div>
                </td>
            </tr>
        `)
        .join("");
}

function atualizarInterface() {
    if (!nuvemConfigurada) {
        salvarLocalmente();
    }
    atualizarPainel();
    renderizarTabela();
}

async function supabaseAuthRequest(path, { method = "GET", body, accessToken } = {}) {
    const headers = {
        apikey: supabaseApiKey,
        Accept: "application/json"
    };

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }
    if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const responseBody = await response.text();

    if (!response.ok) {
        throw new Error(`Supabase (${response.status}): ${responseBody || response.statusText}`);
    }
    if (!responseBody) {
        return null;
    }
    return JSON.parse(responseBody);
}

function salvarSessao(dados) {
    if (!dados.access_token || !dados.refresh_token) {
        throw new Error("A resposta de autenticação não incluiu os tokens necessários.");
    }

    const novaSessao = {
        access_token: dados.access_token,
        refresh_token: dados.refresh_token,
        expires_at: Number(dados.expires_at) ||
            Math.floor(Date.now() / 1000) + Number(dados.expires_in || 3600)
    };
    localStorage.setItem(sessionStorageKey, JSON.stringify(novaSessao));
    sessao = novaSessao;
}

function limparSessao() {
    sessao = null;
    editorAutorizado = false;
    localStorage.removeItem(sessionStorageKey);
}

function respostaDeAutenticacaoNegada(error) {
    return /^Supabase \((400|401|403)\):/.test(error.message);
}

async function obterAccessTokenValido() {
    if (!sessao) {
        return null;
    }

    if (Number(sessao.expires_at) * 1000 <= Date.now() + 60000) {
        try {
            const renovada = await supabaseAuthRequest("token?grant_type=refresh_token", {
                method: "POST",
                body: { refresh_token: sessao.refresh_token }
            });
            salvarSessao(renovada);
        } catch (error) {
            if (respostaDeAutenticacaoNegada(error)) {
                limparSessao();
                atualizarControlesAcesso();
                renderizarTabela();
            }
            throw new Error(`Sua sessão expirou. Entre novamente. ${error.message}`);
        }
    }

    return sessao.access_token;
}

async function validarSessaoSalva() {
    if (!sessao) {
        editorAutorizado = false;
        return "";
    }

    try {
        const accessToken = await obterAccessTokenValido();
        await supabaseAuthRequest("user", { accessToken });
    } catch (error) {
        if (respostaDeAutenticacaoNegada(error) || !sessao) {
            limparSessao();
            atualizarControlesAcesso();
            renderizarTabela();
            return `Sua sessão não está mais válida; entre para alterar os cadastros. ${error.message}`;
        }
        return `Não foi possível validar a sessão: ${error.message}`;
    }

    try {
        editorAutorizado = await verificarPermissaoEditor();
        atualizarControlesAcesso();
        return editorAutorizado
            ? ""
            : "Conta conectada sem permissão de edição. Somente usuários autorizados podem alterar os cadastros.";
    } catch (error) {
        editorAutorizado = false;
        atualizarControlesAcesso();
        return `Não foi possível verificar a permissão de edição: ${error.message}`;
    }
}

async function supabaseRequest(path, { method = "GET", body, prefer } = {}) {
    const accessToken = await obterAccessTokenValido();
    const headers = {
        apikey: supabaseApiKey,
        Accept: "application/json"
    };

    if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
    } else if (supabaseApiKey.startsWith("eyJ")) {
        headers.Authorization = `Bearer ${supabaseApiKey}`;
    }
    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }
    if (prefer) {
        headers.Prefer = prefer;
    }

    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const responseBody = await response.text();

    if (!response.ok) {
        if (response.status === 401 && accessToken) {
            limparSessao();
            atualizarControlesAcesso();
            renderizarTabela();
            throw new Error("Sua sessão não é mais válida. Entre novamente.");
        }
        throw new Error(`Supabase (${response.status}): ${responseBody || response.statusText}`);
    }
    if (!responseBody) {
        return null;
    }
    return JSON.parse(responseBody);
}

function obterIdDoDispositivo() {
    let id = localStorage.getItem(deviceIdKey);
    if (!id) {
        id = window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(deviceIdKey, id);
    }
    return id;
}

async function importarClientesLocais() {
    if (localStorage.getItem(migrationMarkerKey) === "true") {
        return false;
    }

    const locais = carregarClientesLocais();
    if (locais.length === 0) {
        return false;
    }

    const deviceId = obterIdDoDispositivo();
    const registros = locais
        .filter(cliente => typeof cliente.nome === "string" && cliente.nome.trim())
        .map((cliente, indice) => ({
            nome: cliente.nome.trim(),
            telefone: typeof cliente.telefone === "string" ? cliente.telefone.trim() : "",
            email: typeof cliente.email === "string" ? cliente.email.trim() : "",
            status: cliente.status === "Inativo" ? "Inativo" : "Ativo",
            migration_key: `${deviceId}:${cliente.id ?? indice}`
        }));

    if (registros.length > 0) {
        await supabaseRequest("clientes?on_conflict=migration_key", {
            method: "POST",
            body: registros,
            prefer: "resolution=ignore-duplicates,return=minimal"
        });
        localStorage.setItem(migrationMarkerKey, "true");
    }

    return registros.length > 0;
}

async function carregarClientesDaNuvem() {
    clientes = await supabaseRequest("clientes?select=*&order=created_at.desc");
    atualizarPainel();
    renderizarTabela();
}

async function verificarPermissaoEditor() {
    const editores = await supabaseRequest("editores?select=user_id&limit=1");
    return editores.length > 0;
}

async function iniciar() {
    atualizarControlesAcesso();

    if (!nuvemConfigurada) {
        definirPronto(true);
        mostrarAviso(
            erroLeituraLocal
                ? `Não foi possível carregar os cadastros locais: ${erroLeituraLocal.message}`
                : supabaseApiKey &&
                    !supabaseApiKey.includes("SUA_CHAVE") &&
                    !chavePublicaValida(supabaseApiKey)
                    ? "A chave do Supabase não é uma chave pública anon/publishable. Não use uma chave secret ou service_role."
                    : "Modo local: configure o Supabase para compartilhar os cadastros entre usuários.",
            erroLeituraLocal ? "error" : "local"
        );
        atualizarInterface();
        return;
    }

    definirPronto(false);
    mostrarAviso("Conectando ao banco de dados compartilhado...");

    try {
        const avisoSessao = await validarSessaoSalva();
        const importou = editorAutorizado ? await importarClientesLocais() : false;
        await carregarClientesDaNuvem();
        definirPronto(true);
        atualizarControlesAcesso();
        mostrarAviso(
            editorAutorizado
                ? importou
                    ? "Conectado. Os registros locais foram importados; qualquer visitante pode ver e usuários autorizados podem editar."
                    : "Conectado com acesso de edição. Os dados são visíveis a todos os visitantes."
                : avisoSessao ||
                    (sessao
                        ? "Conta conectada sem permissão de edição. Solicite autorização ao responsável pelo painel."
                        : "Conectado em modo somente leitura. Entre com uma conta autorizada para cadastrar, editar ou excluir."),
            editorAutorizado ? "success" : "local"
        );
    } catch (error) {
        definirPronto(false);
        mostrarAviso(`Falha ao conectar ou carregar dados da nuvem: ${error.message}`, "error");
        console.error("Falha na conexão com o Supabase.", error);
    }
}

function fecharLogin() {
    elements.authDialog.close();
    elements.authForm.reset();
    elements.authError.textContent = "";
}

async function sairDaConta() {
    let erroSaida = null;
    try {
        if (sessao) {
            await supabaseAuthRequest("logout", {
                method: "POST",
                accessToken: sessao.access_token
            });
        }
    } catch (error) {
        erroSaida = error;
    } finally {
        limparSessao();
        atualizarControlesAcesso();
    }

    try {
        await carregarClientesDaNuvem();
        definirPronto(true);
        atualizarControlesAcesso();
        mostrarAviso(
            erroSaida
                ? `Sessão removida deste navegador, mas não confirmada pelo servidor: ${erroSaida.message}`
                : "Sessão encerrada. O painel está em modo somente leitura.",
            erroSaida ? "error" : "local"
        );
    } catch (error) {
        definirPronto(false);
        mostrarAviso(`Sessão encerrada, mas não foi possível carregar os cadastros: ${error.message}`, "error");
    }
}

elements.authButton.addEventListener("click", async () => {
    if (sessao) {
        await sairDaConta();
        return;
    }

    elements.authDialog.showModal();
    elements.loginEmail.focus();
});

document.getElementById("closeAuthDialog").addEventListener("click", fecharLogin);
document.getElementById("cancelAuthDialog").addEventListener("click", fecharLogin);

elements.authForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submitButton = elements.authForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    elements.authError.textContent = "";

    try {
        const dadosSessao = await supabaseAuthRequest("token?grant_type=password", {
            method: "POST",
            body: {
                email: elements.loginEmail.value.trim(),
                password: elements.loginPassword.value
            }
        });
        salvarSessao(dadosSessao);
    } catch (error) {
        elements.authError.textContent = `Não foi possível entrar: ${error.message}`;
        elements.loginPassword.focus();
        console.error("Falha no login.", error);
        submitButton.disabled = false;
        return;
    }

    editorAutorizado = false;
    atualizarControlesAcesso();
    fecharLogin();
    definirPronto(false);

    try {
        editorAutorizado = await verificarPermissaoEditor();
        const importou = editorAutorizado ? await importarClientesLocais() : false;
        await carregarClientesDaNuvem();
        definirPronto(true);
        atualizarControlesAcesso();
        mostrarAviso(
            !editorAutorizado
                ? "Conta conectada sem permissão de edição. Solicite autorização ao responsável pelo painel."
                : importou
                    ? "Login autorizado. Os registros deste navegador foram importados para a nuvem."
                    : "Login autorizado. Você pode cadastrar, editar e excluir clientes.",
            editorAutorizado ? "success" : "local"
        );
    } catch (error) {
        definirPronto(false);
        atualizarControlesAcesso();
        mostrarAviso(`Login realizado, mas não foi possível verificar permissões ou carregar dados: ${error.message}`, "error");
        console.error("Falha após autenticação.", error);
    } finally {
        submitButton.disabled = false;
    }
});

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
    if (!dadosProntos || (nuvemConfigurada && !editorAutorizado)) {
        mostrarAviso("Entre com uma conta autorizada antes de alterar os cadastros.", "error");
        return;
    }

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

elements.form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!dadosProntos || (nuvemConfigurada && !editorAutorizado)) {
        mostrarAviso("Entre com uma conta autorizada antes de salvar alterações.", "error");
        return;
    }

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

    try {
        if (nuvemConfigurada) {
            if (clienteEditando) {
                await supabaseRequest(`clientes?id=eq.${encodeURIComponent(clienteEditando.id)}`, {
                    method: "PATCH",
                    body: dados,
                    prefer: "return=minimal"
                });
            } else {
                await supabaseRequest("clientes", {
                    method: "POST",
                    body: dados,
                    prefer: "return=minimal"
                });
            }
        } else if (clienteEditando) {
            Object.assign(clienteEditando, dados);
        } else {
            const novoId = clientes.length ? Math.max(...clientes.map(cliente => cliente.id)) + 1 : 1;
            clientes.push({ id: novoId, ...dados });
        }

        fecharFormulario();
        if (nuvemConfigurada) {
            await carregarClientesDaNuvem();
            mostrarAviso("Alterações salvas e compartilhadas na nuvem.", "success");
        } else {
            atualizarInterface();
        }
    } catch (error) {
        mostrarAviso(`Não foi possível confirmar a gravação do cliente: ${error.message}`, "error");
        console.error("Falha ao salvar cliente.", error);
    }
});

elements.clientsTable.addEventListener("click", async event => {
    const botao = event.target.closest("[data-action]");
    if (!botao || !dadosProntos) return;
    if (nuvemConfigurada && !editorAutorizado) {
        mostrarAviso("Entre com uma conta autorizada para alterar os cadastros.", "error");
        return;
    }

    const id = Number(botao.dataset.id);
    const cliente = clientes.find(item => item.id === id);
    if (!cliente) return;

    if (botao.dataset.action === "edit") {
        abrirFormulario(cliente);
    }

    if (botao.dataset.action === "delete" && confirm(`Excluir o cliente "${cliente.nome}"?`)) {
        try {
            if (nuvemConfigurada) {
                await supabaseRequest(`clientes?id=eq.${encodeURIComponent(id)}`, {
                    method: "DELETE",
                    prefer: "return=minimal"
                });
                await carregarClientesDaNuvem();
                mostrarAviso("Cliente excluído da nuvem.", "success");
            } else {
                clientes = clientes.filter(item => item.id !== id);
                atualizarInterface();
            }
        } catch (error) {
            mostrarAviso(`Não foi possível excluir o cliente: ${error.message}`, "error");
            console.error("Falha ao excluir cliente.", error);
        }
    }
});

elements.searchInput.addEventListener("input", renderizarTabela);
elements.statusFilter.addEventListener("change", renderizarTabela);

iniciar();
