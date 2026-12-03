import { Routes } from '@angular/router';
import { LoginComponent } from './login.component';
import { DashboardComponent } from './dashboard.component';
import { ServiceDetailComponent } from './service-detail.component';
import { RulesComponent } from './rules.component';
import { authGuard, operatorGuard } from './guards';
export const routes: Routes = [{ path: 'login', component: LoginComponent },
{ path: '', component: DashboardComponent, canActivate: [authGuard] },
{ path: 'services/:id', component: ServiceDetailComponent, canActivate: [authGuard] },
{ path: 'rules', component: RulesComponent, canActivate: [authGuard, operatorGuard] },
{ path: '**', redirectTo: '' }];
