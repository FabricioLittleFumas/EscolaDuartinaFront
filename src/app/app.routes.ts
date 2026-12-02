import { inject } from '@angular/core';
import { AuthService } from './auth-service';
import { Router } from '@angular/router';
import { Routes } from '@angular/router';
import { Home } from './home/home';
import { LoggSystem } from './logg-system/logg-system';
import { podeAcessarLogSystem } from './service/log-system.guard';
import { ListaUsuarios } from './lista-usuarios/lista-usuarios';
// import { ListaAlunos } from './lista-alunos/lista-alunos';

export const routes: Routes = [
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: 'home', component: Home },
  {
    path: 'myProfile',
    title: 'Meu perfil | EMEF José Sabbag',
    canActivate: [() => inject(AuthService).isLoggedIn() || inject(Router).createUrlTree(['/home'])],
    loadComponent: () => import('./my-profile/my-profile').then(({ MyProfile }) => MyProfile),
  },
  {
    path: 'historia',
    title: 'História da EMEF José Sabbag | Duartina',
    loadComponent: () => import('./landing-page/landing-page').then(({ LandingPage }) => LandingPage),
  },
  { path: 'usuarios', component: ListaUsuarios, canActivate: [() => inject(AuthService).temAuthority('ADMIN') || inject(Router).createUrlTree(['/home'])] },
  { path: 'log-system', component: LoggSystem, canActivate: [podeAcessarLogSystem] },
  {
    path: 'atualizacao-system',
    title: 'Atualização | EMEF José Sabbag',
    canActivate: [podeAcessarLogSystem],
    loadComponent: () => import('./atualizacao-system/atualizacao-system').then(({ AtualizacaoSystem }) => AtualizacaoSystem),
  },
  // { path: 'lista', component: ListaAlunos }
];
