import { CommonModule, DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { finalize, firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../service/api-base-url';
import { TokenService } from '../service/token-service';

type Repositorio = {
  nome: string;
  owner: string;
  repo: string;
  branch: string;
  localCommit: string;
  remotoCommit?: string;
  mensagem?: string;
  data?: string;
  quantidade?: number;
  erro?: string;
  atualizado?: boolean;
  resultado?: string;
};

type RespostaAtualizacao = Omit<Repositorio, 'quantidade' | 'erro'> & {
  quantidadeNovosCommits: number;
};

type ProgressoAtualizacao = {
  percentual: number;
  repositorio: string;
  mensagem: string;
  concluido: boolean;
  erro: boolean;
  resultados: RespostaAtualizacao[];
};

@Component({
  selector: 'app-atualizacao-system',
  standalone: true,
  imports: [CommonModule, DatePipe, ButtonModule],
  templateUrl: './atualizacao-system.html',
  styleUrl: './atualizacao-system.css',
})
export class AtualizacaoSystem {
  verificando = false;
  atualizando = false;
  percentualAtualizacao = 0;
  progressoMensagem = '';
  resultadoVerificado = false;
  erro = '';
  mensagemAtualizacao = '';
  readonly repositorios: Repositorio[] = [
    {
      nome: 'Aplicação Angular',
      owner: 'FabricioLittleFumas',
      repo: 'EscolaDuartinaFront',
      branch: 'master',
      localCommit: 'b60649006f93a5342a124483ec07a3209d6ac3d7',
    },
    {
      nome: 'API Spring',
      owner: 'FabricioLittleFumas',
      repo: 'ProjetoEscola',
      branch: 'master',
      localCommit: '35439719ebd9d7fd17930c66b3fe0a30c27a5641',
    },
  ];

  constructor(
    private readonly http: HttpClient,
    private readonly cdr: ChangeDetectorRef,
    private readonly tokenService: TokenService
  ) {}

  verificarAtualizacao(): void {
    if (this.verificando) return;
    this.verificando = true;
    this.erro = '';
    this.mensagemAtualizacao = '';
    this.resultadoVerificado = false;
    this.repositorios.forEach(repo => {
      repo.quantidade = undefined;
      repo.erro = undefined;
    });

    this.http.get<RespostaAtualizacao[]>(`${API_BASE_URL}/atualizacoes`).pipe(
      finalize(() => {
        this.verificando = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: resultados => {
        resultados.forEach((resultado, index) => {
          const repo = this.repositorios.find(item => item.repo === resultado.repo);
          if (!repo) return;
          repo.remotoCommit = resultado.remotoCommit;
          repo.mensagem = resultado.mensagem;
          repo.data = resultado.data;
          repo.quantidade = resultado.quantidadeNovosCommits;
        });
        this.resultadoVerificado = true;
        this.cdr.detectChanges();
      },
      error: (error: HttpErrorResponse) => {
        this.erro = error.status === 403
          ? 'A API recusou a consulta. Confirme se sua sessão de administrador continua válida.'
          : error.status === 404
            ? 'A rota de atualização não foi encontrada no backend. Atualize e reinicie a API Spring.'
            : error.status === 0
              ? 'Não foi possível conectar ao backend. Verifique se a API Spring está ativa.'
              : `Falha ao consultar atualizações (HTTP ${error.status}). ${error.message}`;
      }
    });
  }

  get haAtualizacao(): boolean {
    return this.repositorios.some(repo => (repo.quantidade ?? 0) > 0);
  }

  async atualizar(): Promise<void> {
    if (!this.resultadoVerificado || !this.haAtualizacao || this.atualizando) return;
    this.atualizando = true;
    this.erro = '';
    this.mensagemAtualizacao = '';
    this.percentualAtualizacao = 0;
    this.progressoMensagem = 'Conectando ao serviço de atualização...';
    this.cdr.detectChanges();

    try {
      const token = this.tokenService.accessToken;
      if (!token) throw new Error('Sua sessão expirou. Entre novamente como administrador.');

      let response = await this.abrirCanalAtualizacao(token);
      if (response.status === 401 && this.tokenService.refreshToken) {
        try {
          const tokens = await firstValueFrom(this.tokenService.refreshAccessToken());
          response = await this.abrirCanalAtualizacao(tokens.accessToken);
        } catch {
          throw new Error('Sua sessão expirou. Entre novamente como administrador.');
        }
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('A sessão não tem autorização de administrador para atualizar os projetos.');
        }
        if (response.status === 404) throw new Error('A rota de progresso não foi encontrada. Reinicie a API Spring atualizada.');
        throw new Error(`A API recusou a atualização (HTTP ${response.status}).`);
      }
      if (!response.body) throw new Error('A API não abriu o canal de progresso da atualização.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let concluido = false;
      while (!concluido) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const eventos = buffer.split(/\r?\n\r?\n/);
        buffer = eventos.pop() ?? '';

        for (const evento of eventos) {
          const data = evento.split(/\r?\n/)
            .filter(linha => linha.startsWith('data:'))
            .map(linha => linha.slice(5).trim())
            .join('\n');
          if (!data) continue;
          const progresso = JSON.parse(data) as ProgressoAtualizacao;
          this.percentualAtualizacao = Math.max(0, Math.min(100, progresso.percentual));
          this.progressoMensagem = progresso.mensagem;
          if (progresso.resultados?.length) this.aplicarResultados(progresso.resultados);
          if (progresso.concluido) {
            concluido = true;
            this.resultadoVerificado = true;
            this.mensagemAtualizacao = progresso.mensagem;
            if (progresso.erro) this.mensagemAtualizacao += ' Consulte o resultado de cada repositório.';
          }
          this.cdr.detectChanges();
        }
        if (done && !concluido) throw new Error('A conexão terminou antes de a atualização ser concluída.');
      }
    } catch (error: unknown) {
      this.erro = error instanceof TypeError
        ? 'Não foi possível conectar à API Spring. Confira se ela está ativa na porta 8081.'
        : error instanceof Error ? error.message : 'Falha inesperada ao atualizar os projetos.';
    } finally {
      this.atualizando = false;
      this.cdr.detectChanges();
    }
  }

  private aplicarResultados(resultados: RespostaAtualizacao[]): void {
    resultados.forEach(resultado => {
      const repo = this.repositorios.find(item => item.repo === resultado.repo);
      if (!repo) return;
      repo.localCommit = resultado.localCommit;
      repo.remotoCommit = resultado.remotoCommit;
      repo.mensagem = resultado.mensagem;
      repo.data = resultado.data;
      repo.quantidade = resultado.quantidadeNovosCommits;
      repo.atualizado = resultado.atualizado;
      repo.resultado = resultado.resultado;
    });
  }

  private abrirCanalAtualizacao(token: string): Promise<Response> {
    return fetch(`${API_BASE_URL}/atualizacoes/atualizar/progresso`, {
      method: 'POST',
      headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  }
}
