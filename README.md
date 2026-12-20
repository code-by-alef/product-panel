# Painel de Produtos / Product Panel

[Português](#português) · [English](#english)

## Português

Consulte os produtos de uma papelaria, procure por nome ou SKU e filtre os que estão abaixo do estoque mínimo. Cada produto permite registrar entradas, saídas e ajustes por contagem física, com um motivo.

### Iniciar no Windows

Extraia o ZIP em uma pasta e abra [ProductPanel.bat](ProductPanel.bat). É preciso ter Node.js 22 ou superior. O lançador abre o navegador no endereço local. Use `Ctrl+C` no terminal para encerrar.

- **Demonstração:** o painel abre com dados fictícios. As movimentações ficam em memória nesta aba até recarregar ou fechar a página. Elas podem ser testadas com a API desligada.
- **API conectada:** abra o `InventoryAPI.bat` do [Projeto 05](https://github.com/code-by-alef/inventory-api/releases/tag/v1.0.0). No painel, selecione **Fonte dos dados**, cole o endereço mostrado no terminal da API e clique em **Conectar**. Para testar ambos os projetos com estoque fictício, inicie o Projeto 05 com `InventoryAPI.bat --demo`.

Na demonstração, ative **Abaixo do mínimo** e registre uma entrada de 5 unidades para **Caneta azul**. O saldo passa de 9 para 14, acima do mínimo de 10, e a caneta sai do resultado filtrado.

No modo conectado, a API valida os saldos e guarda o histórico. Clique em **Atualizar** para buscar mudanças feitas em outro cliente. Para ajustes, informe a quantidade contada, inclusive zero. Para entradas e saídas, informe a quantidade movimentada. Se a resposta de uma movimentação se perder, confira o saldo atualizado antes de enviar novamente.

### Verificação

```sh
node --test
node server.js --check
```

Para testar com o Projeto 05, defina `INVENTORY_PROJECT` com a pasta desse projeto e `INVENTORY_PYTHON` com o caminho do Python que tem as dependências da API. A suíte inicia a API em modo de demonstração com banco temporário. O Node.js encaminha somente as consultas de produtos e os registros de movimentações para a API local.

## English

Browse a stationery shop's products, search by name or SKU, and filter items below the minimum stock. Record receipts, issues, and physical counts with a reason directly from a product row.

### Run on Windows

Extract the ZIP to a folder and open [ProductPanel.bat](ProductPanel.bat) with Node.js 22 or later. The launcher opens the browser on a local address. Press `Ctrl+C` in the terminal to stop the panel.

- **Demo:** the panel opens with fictional data. Changes stay in the current tab's memory until it is reloaded or closed. The demo runs with the API turned off.
- **Connected:** start `InventoryAPI.bat` from [Project 05](https://github.com/code-by-alef/inventory-api/releases/tag/v1.0.0). In the panel, select **Fonte dos dados**, paste the address shown in the API terminal, and select **Conectar**. To test both projects with fictional data, start Project 05 with `InventoryAPI.bat --demo`.

In the demo, enable **Abaixo do mínimo** and record a receipt of 5 units for **Caneta azul**. The stock goes from 9 to 14, above the minimum of 10, and the pen leaves the filtered results.

In connected mode, the API validates balances and stores movement history. Select **Atualizar** to retrieve changes made by another client. For a stock adjustment, enter the physical count, including zero. For receipts and issues, enter the number of units moved. If the response to a movement is lost, update the balance before trying again.

### Verification

```sh
node --test
node server.js --check
```

To run the integration test, set `INVENTORY_PROJECT` to the Project 05 folder and `INVENTORY_PYTHON` to the Python executable with the API dependencies installed. The test starts the API in demo mode with a temporary database. The Node.js server forwards only product queries and movement records to the local API.

## Licença / License

[MIT](LICENSE)
