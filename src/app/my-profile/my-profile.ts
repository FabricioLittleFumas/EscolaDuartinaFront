import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TimeoutError, finalize, take, timeout } from 'rxjs';
import { AuthService } from '../auth-service';
import { PerfilAtualizado, UsuarioService } from '../service/usuario-service';
import { TokenService } from '../service/token-service';
import { mensagemErroApi } from '../utils/http-error-message';

@Component({
  selector: 'app-my-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, InputTextModule],
  templateUrl: './my-profile.html',
  styleUrl: './my-profile.css',
})
export class MyProfile implements OnInit {
  carregando = false;
  salvando = false;
  nome = '';
  email = '';
  novaSenha = '';
  confirmarSenha = '';
  erro = '';
  sucesso = '';
  perfilCarregado = false;

  constructor(
    private readonly usuarioService: UsuarioService,
    private readonly tokenService: TokenService,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.carregarPerfil();
  }

  carregarPerfil(): void {
    if (this.carregando || this.salvando || this.perfilCarregado) return;
    this.carregando = true;
    this.erro = '';
    this.sucesso = '';
    this.usuarioService.meuPerfil().pipe(
      take(1),
      timeout({ first: 15_000 }),
      finalize(() => {
        this.carregando = false;
        this.cdr.markForCheck();
      }),
    ).subscribe({
      next: perfil => {
        this.nome = perfil.name ?? '';
        this.email = perfil.email ?? '';
        this.perfilCarregado = true;
        this.cdr.markForCheck();
      },
      error: (error: unknown) => {
        this.erro = error instanceof TimeoutError
          ? 'O servidor demorou para responder. Verifique se a API está ativa e tente novamente.'
          : error instanceof HttpErrorResponse
            ? mensagemErroApi(error, 'Não foi possível carregar seu perfil.')
            : 'Não foi possível carregar seu perfil. Tente novamente.';
        this.cdr.markForCheck();
      },
    });
  }

  salvar(): void {
    if (this.salvando || this.carregando) return;
    this.erro = '';
    this.sucesso = '';
    const name = this.nome.trim();
    const email = this.email.trim();
    if (name.length < 3 || name.length > 100) {
      this.erro = 'Informe um nome entre 3 e 100 caracteres.';
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      this.erro = 'Informe um e-mail válido.';
      return;
    }
    if (this.novaSenha && this.novaSenha.length < 8) {
      this.erro = 'A nova senha deve ter pelo menos 8 caracteres.';
      return;
    }
    if (this.novaSenha !== this.confirmarSenha) {
      this.erro = 'A confirmação da senha não confere.';
      return;
    }

    const alteracao: { name: string; email: string; password?: string } = { name, email };
    if (this.novaSenha) alteracao.password = this.novaSenha;
    this.salvando = true;
    this.usuarioService.atualizarMeuPerfil(alteracao)
      .pipe(finalize(() => {
        this.salvando = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: (perfil: PerfilAtualizado) => {
          if (!perfil?.accessToken || !perfil?.refreshToken) {
            this.tokenService.clearTokens();
            this.authService.notificarLogout();
            this.erro = 'Os dados foram atualizados, mas não foi possível renovar sua sessão. Entre novamente.';
            return;
          }
          this.tokenService.setTokens({ accessToken: perfil.accessToken, refreshToken: perfil.refreshToken });
          this.authService.notificarLogin();
          this.nome = perfil.name;
          this.email = perfil.email;
          this.novaSenha = '';
          this.confirmarSenha = '';
          this.sucesso = 'Seu perfil foi atualizado com sucesso.';
          this.cdr.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.erro = mensagemErroApi(error, 'Não foi possível atualizar seu perfil.');
          this.cdr.markForCheck();
        },
      });
  }

  voltar(): void {
    void this.router.navigate(['/home']);
  }

  limparMensagemErro(): void {
    this.erro = '';
  }
}
