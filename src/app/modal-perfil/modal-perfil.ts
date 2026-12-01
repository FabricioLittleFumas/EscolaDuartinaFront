import { CommonModule } from '@angular/common';
import { Component, EventEmitter, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { mensagemErroApi } from '../utils/http-error-message';
import { PerfilAtualizado, PerfilUsuario, UsuarioService } from '../service/usuario-service';
import { AuthService } from '../auth-service';
import { TokenService } from '../service/token-service';
import { Subject, takeUntil } from 'rxjs';

@Component({
  selector: 'app-modal-perfil',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, DialogModule, InputTextModule],
  templateUrl: './modal-perfil.html',
  styleUrl: './modal-perfil.css'
})
export class ModalPerfil implements OnDestroy {
  @Output() perfilAtualizado = new EventEmitter<PerfilUsuario>();

  visivel = false;
  carregando = false;
  salvando = false;
  nome = '';
  email = '';
  novaSenha = '';
  confirmarSenha = '';
  erro = '';
  private readonly destroy$ = new Subject<void>();
  private requisicaoPerfil = 0;

  constructor(
    private usuarioService: UsuarioService,
    private tokenService: TokenService,
    private authService: AuthService
  ) {}

  showDialog(): void {
    const requisicaoAtual = ++this.requisicaoPerfil;
    this.visivel = true;
    this.carregando = true;
    this.salvando = false;
    this.erro = '';
    this.nome = '';
    this.email = '';
    this.novaSenha = '';
    this.confirmarSenha = '';
    this.usuarioService.meuPerfil().pipe(takeUntil(this.destroy$)).subscribe({
      next: perfil => {
        if (requisicaoAtual !== this.requisicaoPerfil || !this.visivel) return;
        this.nome = perfil.name;
        this.email = perfil.email;
        this.carregando = false;
      },
      error: (error: HttpErrorResponse) => {
        if (requisicaoAtual !== this.requisicaoPerfil || !this.visivel) return;
        this.carregando = false;
        this.erro = mensagemErroApi(error, 'Não foi possível carregar seu perfil.');
        this.email = '';
      }
    });
  }

  salvar(): void {
    if (this.salvando || this.carregando) return;
    this.erro = '';
    const nome = this.nome.trim();
    if (nome.length < 3 || nome.length > 100) {
      this.erro = 'Informe um nome entre 3 e 100 caracteres.';
      return;
    }
    const email = this.email.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      this.erro = 'Informe um e-mail válido.';
      return;
    }
    if (this.novaSenha.trim() && this.novaSenha.length < 8) {
      this.erro = 'A nova senha deve ter pelo menos 8 caracteres.';
      return;
    }
    if (this.novaSenha !== this.confirmarSenha) {
      this.erro = 'A confirmação da senha não confere.';
      return;
    }

    const alteracao: { name: string; email: string; password?: string } = { name: nome, email };
    if (this.novaSenha.trim()) alteracao.password = this.novaSenha;

    this.salvando = true;
    const requisicaoAtual = this.requisicaoPerfil;
    this.usuarioService.atualizarMeuPerfil(alteracao).pipe(takeUntil(this.destroy$)).subscribe({
      next: (perfil: PerfilAtualizado) => {
        if (requisicaoAtual !== this.requisicaoPerfil || !this.visivel) return;
        if (!perfil?.accessToken || !perfil?.refreshToken) {
          this.salvando = false;
          this.erro = 'O servidor atualizou seus dados, mas não renovou a sessão. Entre novamente para continuar.';
          this.tokenService.clearTokens();
          this.authService.notificarLogout();
          return;
        }
        this.salvando = false;
        this.tokenService.setTokens({ accessToken: perfil.accessToken, refreshToken: perfil.refreshToken });
        this.authService.notificarLogin();
        this.perfilAtualizado.emit(perfil);
        this.visivel = false;
      },
      error: (error: HttpErrorResponse) => {
        if (requisicaoAtual !== this.requisicaoPerfil || !this.visivel) return;
        this.salvando = false;
        this.erro = mensagemErroApi(error, 'Não foi possível atualizar seu perfil.');
      }
    });
  }

  limparSenha(): void {
    this.requisicaoPerfil++;
    this.carregando = false;
    this.novaSenha = '';
    this.confirmarSenha = '';
    this.salvando = false;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
