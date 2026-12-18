import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './about.html',
  styleUrl: './about.scss'
})
export class AboutComponent {
  // A bemutatkozó oldal publikus: bejelentkezve a foglalásra, kijelentkezve a regisztrációra/bejelentkezésre terelünk
  readonly isLoggedIn = !!sessionStorage.getItem('token');
  readonly year = new Date().getFullYear();

  readonly highlights = [
    { value: '0–24', label: 'online foglalás' },
    { value: '1 év', label: 'előre foglalható' },
    { value: '0 perc', label: 'várakozás a rendelőben' },
    { value: 'Azonnali', label: 'értesítés minden változásról' },
  ];

  readonly features = [
    {
      icon: 'stethoscope',
      title: 'Tapasztalt szakorvosok',
      text: 'Belgyógyászattól a bőrgyógyászatig: elismert szakemberek, akik időt szánnak Önre és a kérdéseire.',
    },
    {
      icon: 'clock',
      title: 'Pontos időpontok',
      text: 'Nálunk az időpont tényleg időpont. A naptár valós időben mutatja a szabad sávokat, így nincs ráfoglalás és sorban állás.',
    },
    {
      icon: 'shield',
      title: 'Biztonságos adatkezelés',
      text: 'Egészségügyi adatait titkosított kapcsolaton, szigorú jogosultságkezeléssel tároljuk – csak az láthatja, akinek feladata.',
    },
    {
      icon: 'bell',
      title: 'Mindig képben van',
      text: 'Ha módosul vagy jóváhagyásra kerül egy időpontja, rögtön értesítést kap – nem kell telefonálgatnia.',
    },
  ];

  readonly steps = [
    { title: 'Regisztráljon', text: 'Pár adat megadásával létrehozza fiókját, majd kiegészíti telefonszámával és TAJ számával.' },
    { title: 'Válasszon időpontot', text: 'Kiválasztja az orvost és a szolgáltatást, a naptárban pedig a szabad sávok közül az Önnek megfelelőt.' },
    { title: 'Jöjjön el – pontosan', text: 'A megadott időben már várjuk. Ha közbejön valami, az időpontot online is módosíthatja.' },
  ];
}
