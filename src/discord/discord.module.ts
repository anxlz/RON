import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { ApprovalsModule } from '../approvals/approvals.module';
import { GuildConfigModule } from '../guild-config/guild-config.module';
import { IdSequencerModule } from '../id-sequencer/id-sequencer.module';
import { LoggingModule } from '../logging/logging.module';
import { MembersModule } from '../members/members.module';
import { NICKNAME_RENAMER, NicknameSyncService } from '../nickname-sync/nickname-sync.service';
import { ApprovalDeleteCommand } from './commands/approval-delete.command';
import { ApprovalEditCommand } from './commands/approval-edit.command';
import { ApproveCommand } from './commands/approve.command';
import { CommandRegistryService } from './commands/command-registry.service';
import { IdBackfillCommand } from './commands/id-backfill.command';
import { IdEditCommand } from './commands/id-edit.command';
import { IdRemoveCommand } from './commands/id-remove.command';
import { LookupCommand } from './commands/lookup.command';
import { NicknameAutomationCommand } from './commands/nickname-automation.command';
import { SetGuildCommand } from './commands/set-guild.command';
import { SetLogChannelCommand } from './commands/set-log-channel.command';
import { SetModRoleCommand } from './commands/set-mod-role.command';
import { SetOgRoleCommand } from './commands/set-og-role.command';
import { SetStatusCommand } from './commands/set-status.command';
import { DiscordClientService } from './discord-client.service';
import { CommandRegistrarService } from './command-registrar.service';
import { DiscordLogPublisherService } from './discord-log-publisher.service';
import { DiscordNicknameRenamerAdapter } from './discord-nickname-renamer.adapter';
import { DiscordExceptionFilter } from './filters/discord-exception.filter';
import { GuildRestrictionGuard } from './guards/guild-restriction.guard';
import { ModRoleGuard } from './guards/mod-role.guard';
import { OwnerOnlyGuard } from './guards/owner-only.guard';
import { ApprovalButtonHandler } from './listeners/approval-button.handler';
import { GuildMemberAddListener } from './listeners/guild-member-add.listener';
import { GuildMemberRemoveListener } from './listeners/guild-member-remove.listener';
import { InteractionCreateListener } from './listeners/interaction-create.listener';
import { MembershipOrchestratorService } from './membership-orchestrator.service';

@Module({
  imports: [
    MembersModule,
    IdSequencerModule,
    ApprovalsModule,
    LoggingModule,
    GuildConfigModule,
  ],
  providers: [
    DiscordClientService,
    CommandRegistrarService,
    { provide: NICKNAME_RENAMER, useClass: DiscordNicknameRenamerAdapter },
    NicknameSyncService,
    DiscordLogPublisherService,
    MembershipOrchestratorService,

    GuildRestrictionGuard,
    OwnerOnlyGuard,
    ModRoleGuard,
    DiscordExceptionFilter,

    GuildMemberAddListener,
    GuildMemberRemoveListener,
    InteractionCreateListener,
    ApprovalButtonHandler,

    LookupCommand,
    ApproveCommand,
    ApprovalEditCommand,
    ApprovalDeleteCommand,
    NicknameAutomationCommand,
    IdEditCommand,
    IdRemoveCommand,
    IdBackfillCommand,
    SetLogChannelCommand,
    SetModRoleCommand,
    SetOgRoleCommand,
    SetGuildCommand,
    SetStatusCommand,
    CommandRegistryService,
  ],
  exports: [CommandRegistryService, DiscordClientService],
})
export class DiscordModule implements OnModuleInit {
  private readonly logger = new Logger(DiscordModule.name);

  constructor(
    private readonly discordClientService: DiscordClientService,
    private readonly commandRegistrar: CommandRegistrarService,
    private readonly guildMemberAddListener: GuildMemberAddListener,
    private readonly guildMemberRemoveListener: GuildMemberRemoveListener,
    private readonly interactionCreateListener: InteractionCreateListener,
    // Injected purely to ensure it's instantiated and subscribes to LogService.
    private readonly discordLogPublisherService: DiscordLogPublisherService,
  ) {}

  async onModuleInit(): Promise<void> {
    const client = this.discordClientService.client;

    // All listeners -- including 'ready' -- are attached before login() is
    // called below, so there's no race where 'ready' could fire before
    // anything is listening for it.
    client.once('ready', () => {
      this.logger.log(`Logged in as ${client.user?.tag}`);
      this.commandRegistrar.registerCommands().catch((err) => {
        this.logger.error('Unhandled error registering slash commands', err as Error);
      });
    });

    client.on('guildMemberAdd', (member) => {
      void this.guildMemberAddListener.handle(member);
    });

    client.on('guildMemberRemove', (member) => {
      void this.guildMemberRemoveListener.handle(member);
    });

    client.on('interactionCreate', (interaction) => {
      void this.interactionCreateListener.handle(interaction);
    });

    await this.discordClientService.login();
  }
}
