import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CHARACTERS } from '../core/accessory-catalog';
import { count } from '../core/events';
import { APP_URL, TEAM_PAGE } from '../core/app-config';
import { AppState } from '../core/app-state.service';
import { AppNavigation } from '../core/app-navigation.service';
import { decodePhoto, UNREADABLE_PHOTO } from '../core/photo-file';

@Component({
  selector: 'app-welcome',
  template: `
    <input #fileInput hidden type="file" accept="image/*"
      [attr.aria-label]="team ? 'Choose a team photograph' : 'Choose a photograph'"
      [attr.aria-invalid]="uploadError() ? 'true' : null" aria-describedby="upload-status"
      (change)="onFile($event)" />
    @if (team) {
      <main class="team">
        <a class="team__brand" href="/" aria-label="Santify Me! home">
          <img src="art/wordmark.svg" alt="Santify Me!" width="148" height="84" />
        </a>
        <h1 tabindex="-1">Give your team a little Christmas spirit.</h1>
        <div class="team__photos">
          <figure>
            <img src="art/team-before.webp" width="451" height="271" alt="Three colleagues posing for a team photo" />
            <figcaption>Before</figcaption>
          </figure>
          <figure>
            <img src="art/team-after.webp" width="451" height="271" alt="The same colleagues wearing Santa hats and beards" />
            <figcaption>After</figcaption>
          </figure>
        </div>
        <div class="team__actions">
          <p>Turn up to 12 teammates into Santas, elves or even Christmas puddings. Choose from eight festive looks.</p>
          <button class="btn btn--primary" type="button" aria-describedby="upload-status" (click)="fileInput.click()">
            Choose a team photo
          </button>
          <p id="upload-status" class="inline-error" role="status">{{ uploadError() }}</p>
          <button class="btn btn--secondary" type="button" (click)="start('group')">Live group selfie (2–6 people)</button>
          <strong>Free. No sign-up. Photos stay on your device.</strong>
          <button type="button" class="text-btn" aria-haspopup="dialog" (click)="watchDemo(demo, player)">
            <span aria-hidden="true">▶</span> Watch the team photo demo (29s)
          </button>
        </div>
        <section class="team__challenge" aria-labelledby="challenge-heading">
          <h2 id="challenge-heading">The Christmas profile picture challenge</h2>
          <p>Working remotely? Make a <a href="/">solo Christmas avatar</a>, set it as your Slack or Teams photo
            and challenge three colleagues to join in.</p>
          <button type="button" class="btn btn--secondary" (click)="copyChallenge()">Copy team challenge</button>
          <p role="status">{{ challengeStatus() }}</p>
        </section>
      </main>
    } @else {
    <main class="screen welcome">
      <img
        class="welcome__logo"
        src="art/wordmark.svg"
        alt="Santify Me!"
        width="366"
        height="208"
      />

      <h1 tabindex="-1">Give your profile picture a little Christmas spirit.</h1>
      <div class="welcome__intro">
        <strong>Free. No sign-up. Your face stays on your device.</strong>
        <div class="welcome__examples">
          <img src="art/example-rudolph.webp" alt="A child as Rudolph with antlers and a red nose" width="192" height="192" />
          <img src="art/example-tree.webp" alt="A woman framed by a Christmas tree with fairy lights" width="192" height="192" />
          <img src="art/example-pudding.webp" alt="A laughing woman in a Christmas pudding with holly" width="192" height="192" />
          <img class="welcome__family" src="art/example-santa.webp" alt="A family of four in Santa hats and fluffy beards" width="192" height="192" />
        </div>
        8 looks · Photos with up to 12 faces
      </div>

      <div class="welcome__actions">
        <button class="btn btn--primary" type="button" aria-description="Take a live selfie" (click)="start()">Santify me!</button>
        <button class="btn btn--secondary" type="button" aria-describedby="upload-status" (click)="fileInput.click()">
          Choose a photo
        </button>
        <button class="btn btn--secondary" type="button" (click)="start('group')">
          Group selfie (2–6 people)
        </button>
        @if (lastLook(); as look) {
          <button class="text-btn welcome__repeat" type="button" (click)="start('last-look')">
            Take a selfie as {{ look.label }}
          </button>
        }
      </div>
      <p id="upload-status" class="inline-error" role="status">{{ uploadError() }}</p>

      <div class="welcome__team">
        <a class="text-btn" href="/team">Santify your team</a>
        <button type="button" class="text-btn" aria-haspopup="dialog" (click)="watchDemo(demo, player)">
          <span aria-hidden="true">▶</span> Watch demo (29s)
        </button>
      </div>
      <p class="lede">
        {{ looks }}
      </p>
      <p class="privacy-note">
        <span class="privacy-note__star" aria-hidden="true">✦</span>
        Your photos stay private. Even Santa doesn’t get a copy.
      </p>
      <details class="context-help welcome__help">
        <summary>Why does Santify Me need camera access?</summary>
        <p>
          Allow camera access when prompted to see decorations on the live preview before you take a selfie.
          You can also use <strong>Choose a photo</strong> without allowing camera access.
        </p>
      </details>

      <div class="welcome__stage">
        <img class="welcome__star welcome__star--one" src="art/star.svg" alt="" aria-hidden="true" />
        <img class="welcome__star welcome__star--two" src="art/snowflake.svg" alt="" aria-hidden="true" />
        <img
          class="welcome__santa"
          src="art/santa-waving.svg"
          alt=""
          aria-hidden="true"
          width="400"
          height="440"
        />
      </div>
      <p class="tagline">Less corporate. More Christmas.</p>
    </main>
    }
    <dialog #demo class="team-demo" aria-labelledby="demo-title" (close)="player.pause()">
      <header>
        <strong id="demo-title">Team photo demo</strong>
        <button class="text-btn" type="button" (click)="demo.close()">Close</button>
      </header>
      <video #player controls playsinline preload="none" aria-label="Editing a team photo and placing a hat by hand"
        [hidden]="demoFailed()" (error)="demoFailed.set(true)"></video>
      @if (demoFailed()) {
        <p role="status">The video couldn’t play. Follow the steps below or <a href="/team-photo-demo.mp4" download>download the video</a>.</p>
      }
      <details class="context-help" [open]="demoFailed()">
        <summary>Read the steps</summary>
        <ol>
          <li>Choose a photo with up to 12 people and pick Subtle Santa.</li>
          <li>Open Decoration settings and turn off Moustache to keep just the hats.</li>
          <li>Missed someone? Choose Add look manually and drag the new hat onto their head.</li>
          <li>Adjust any other hats, then choose Review photo and Download photo.</li>
        </ol>
      </details>
    </dialog>
  `,
})
export class WelcomeScreen {
  readonly team = TEAM_PAGE;
  readonly challengeStatus = signal('');
  readonly looks = new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(CHARACTERS.map(look => look.label));
  readonly state = inject(AppState);
  readonly uploadError = signal('');
  readonly lastLook = computed(() => CHARACTERS.find(({ id }) => id === this.state.lastChosenCharacter()));
  private readonly destroyRef = inject(DestroyRef);
  private readonly navigation = inject(AppNavigation);
  private uploadRequest = 0;

  readonly demoFailed = signal(false);

  watchDemo(dialog: HTMLDialogElement, player: HTMLVideoElement): void {
    this.demoFailed.set(false);
    dialog.showModal();
    // Keep the video out of the initial page load and offline install.
    if (!player.src || player.error) player.src = '/team-photo-demo.mp4';
    void player.play().catch(() => {
      if (player.error) this.demoFailed.set(true);
    });
  }

  async copyChallenge(): Promise<void> {
    const message = `Christmas profile picture challenge! Make a festive avatar, put it on Slack or Teams and nominate three teammates. ${APP_URL}`;
    try {
      await navigator.clipboard.writeText(message);
      count('challenge_copied');
      this.challengeStatus.set('Challenge copied. Paste it into your team chat.');
    } catch {
      this.challengeStatus.set(`Copy this message into your team chat: ${message}`);
    }
  }

  start(mode: 'solo' | 'group' | 'last-look' = 'solo'): void {
    count(mode === 'group' ? 'group_start' : 'selfie_start');
    if (mode === 'last-look') count(`look_${this.state.character()}`);
    this.uploadRequest++;
    this.state.clearNotice();
    this.state.groupSelfie.set(mode === 'group');
    this.state.selectPhoto(null);
    this.navigation.show(mode === 'last-look' && this.lastLook() ? 'camera' : 'character');
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.loadPhoto(file);
  }

  private async loadPhoto(file: File): Promise<void> {
    const request = ++this.uploadRequest;
    this.uploadError.set('');
    try {
      const image = await decodePhoto(file);
      if (this.destroyRef.destroyed || request !== this.uploadRequest) return;
      this.state.clearNotice();
      this.state.groupSelfie.set(false);
      this.state.selectPhoto(image);
      count('photo_start');
      this.navigation.show('character');
    } catch {
      if (!this.destroyRef.destroyed && request === this.uploadRequest) {
        this.uploadError.set(UNREADABLE_PHOTO);
      }
    }
  }
}
