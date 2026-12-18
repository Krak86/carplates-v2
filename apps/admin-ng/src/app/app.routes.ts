import { Routes } from '@angular/router'

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  {
    path: 'overview',
    loadComponent: () => import('@/pages/overview').then(m => m.Overview),
    title: 'Overview'
  },
  {
    path: 'data-status',
    loadComponent: () => import('@/pages/data-status').then(m => m.DataStatus),
    title: 'Data status'
  },
  {
    path: 'ingest-runs',
    loadComponent: () => import('@/pages/ingest-runs').then(m => m.IngestRuns),
    title: 'Ingest runs'
  },
  {
    path: 'ingest-runs/:id',
    loadComponent: () => import('@/pages/ingest-run').then(m => m.IngestRun),
    title: 'Ingest run'
  },
  {
    path: 'refresh',
    loadComponent: () => import('@/pages/refresh').then(m => m.Refresh),
    title: 'Run refresh'
  },
  {
    path: 'playground',
    loadComponent: () => import('@/pages/playground').then(m => m.Playground),
    title: 'API playground'
  },
  { path: '**', redirectTo: 'overview' }
]
