import { Component } from '@angular/core'
import { Shell } from './layout/shell'

@Component({
  selector: 'adm-root',
  imports: [Shell],
  template: `<adm-shell />`,
})
export class App {}
