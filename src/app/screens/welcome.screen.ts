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
            <span aria-hidden="true">▶</span> See how to decorate a team photo (29s)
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
    } @else {
    <main class="screen welcome">
      <img
        class="welcome__logo"
        src="art/wordmark.svg"
        alt="Santify Me!"
        width="366"
        height="208"
      />

      <h1 tabindex="-1">Give your photos a little Christmas spirit.</h1>
      <div class="welcome__intro">
        <div class="welcome__examples">
          <img src="art/example-rudolph.webp" alt="A child as Rudolph with antlers and a red nose" width="192" height="192" />
          <img src="art/example-tree.webp" alt="A woman framed by a Christmas tree with fairy lights" width="192" height="192" />
          <img src="art/example-pudding.webp" alt="A laughing woman in a Christmas pudding with holly" width="192" height="192" />
          <img class="welcome__family" src="art/example-santa.webp" alt="A family of four in Santa hats and fluffy beards" width="192" height="192" />
        </div>
        <strong>Free · Private · No sign-up</strong>
      </div>

      <div class="welcome__actions">
        <button class="btn btn--primary" type="button" (click)="start()">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
          Take a selfie
        </button>
        <button class="btn btn--secondary" type="button" aria-describedby="upload-status" (click)="fileInput.click()">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/>
            <path d="m3 18 5-5 4 4 5-7 4 5"/>
          </svg>
          Choose a photo
        </button>
        <p id="upload-status" class="inline-error" role="status">{{ uploadError() }}</p>
        <button class="text-btn" type="button" (click)="start('group')">
          Group selfie (2–6 people)
        </button>
        @if (lastLook(); as look) {
          <button class="text-btn welcome__repeat" type="button" (click)="start('last-look')">
            Take a selfie as {{ look.label }}
          </button>
        }
      </div>
      <div class="welcome__team">
        <a class="text-btn" href="/team">Santify your team <span aria-hidden="true">→</span></a>
        <span>8 festive looks · Up to 12 faces</span>
      </div>
      <details class="context-help welcome__help">
        <summary>How it works</summary>
        <ol>
          <li>Take a selfie or choose a photo from your device.</li>
          <li>Pick a festive look. Drag decorations to move them or use Decoration settings to adjust the fit.</li>
          <li>Review your photo, then download or share it.</li>
        </ol>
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
  `,
})
export class WelcomeScreen {
  readonly team = TEAM_PAGE;
  readonly challengeStatus = signal('');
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
