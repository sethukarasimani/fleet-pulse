export type Role = 'operator' | 'viewer';
export interface User { id: string; email: string; role: Role }
export interface AuthResponse { accessToken: string; refreshToken: string; expiresIn: number; user: User }
export interface Service { id: string; name: string; team: string; status: 'healthy' | 'degraded' | 'down' }
export interface MetricEvent {
    type: 'metric'; offset: number; serviceId: string; seq: number; ts: number;
    p95: number; errRate: number; rps: number; status: 'healthy' | 'degraded' | 'down'
}
export interface RuleCondition {
    metric: 'p95' | 'errRate' | 'rps';
    operator: '>' | '>=' | '<' | '<='; threshold: number; durationSec: number
}
export interface Rule { id: string; name: string; conditions: RuleCondition[]; createdAt: number; updatedAt: number }
