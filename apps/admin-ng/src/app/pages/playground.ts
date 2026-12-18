import { Component } from '@angular/core'

/** Hosts the vendored GraphiQL page (`graphiql/`, built into `public/graphiql/`) in a same-origin frame, behind the shell's admin check. */
@Component({
  selector: 'adm-playground',
  templateUrl: './playground.html'
})
export class Playground {}
