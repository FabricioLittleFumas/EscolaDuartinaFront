import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { UsuarioAdmin } from '../service/usuario-service';

export interface EdicaoUsuario {
  id: number;
  name: string;
  email: string;
  password?: string;
}

@Component({
  selector: 'app-modal-edit-user',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, DialogModule, InputTextModule],
  templateUrl: './modal-edit-user.html',
  styleUrl: './modal-edit-user.css',
})
export class ModalEditUser {
  @Output() salvarUsuario = new EventEmitter<EdicaoUsuario>();

  displayModal = false;
  salvando = false;
  erro = '';
  usuario: UsuarioAdmin | null = null;
  nome = '';
  email = '';
  novaSenha = '';
  confirmarSenha = '';

  constructor(private readonly cdr: ChangeDetectorRef) {}

  showDialog(usuario: UsuarioAdmin): void {
    this.usuario = { ...usuario };
    this.nome = this.usuario.name ?? '';
    this.email = this.usuario.email ?? '';
    this.novaSenha = '';
    this.confirmarSenha = '';
    this.erro = '';
    this.salvando = false;
    this.displayModal = true;
    this.cdr.detectChanges();
  }

  closeDialog(): void {
    if (this.salvando) return;
    this.displayModal = false;
    this.erro = '';
  }

  salvar(): void {
    if (!this.usuario || this.salvando) return;
    this.erro = '';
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

    const edicao: EdicaoUsuario = { id: this.usuario.id, name, email };
    if (this.novaSenha) edicao.password = this.novaSenha;
    this.salvando = true;
    this.salvarUsuario.emit(edicao);
  }

  concluirSalvamento(): void {
    this.salvando = false;
    this.displayModal = false;
    this.novaSenha = '';
    this.confirmarSenha = '';
    this.cdr.detectChanges();
  }

  falharSalvamento(mensagem: string): void {
    this.salvando = false;
    this.erro = mensagem;
    this.cdr.detectChanges();
  }
}
