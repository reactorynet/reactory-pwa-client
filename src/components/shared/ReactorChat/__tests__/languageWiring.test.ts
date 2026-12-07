import fs from 'fs';
import path from 'path';
import { parse, visit } from 'graphql';
const read = (name: string) => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
describe('response-language transport wiring', () => {
  it('preserves response language on SSE append/update and paged history reads', () => {
    const source = read('hooks/useChatFactory.tsx');
    expect(source).toContain('responseLanguage: (message.data as any).responseLanguage');
    for (const operation of ['ReactorConversationHistory', 'ReactorConversationArchivedHistory']) {
      const start = source.indexOf(`query ${operation}(`);
      const query = source.slice(start, source.indexOf('`', start));
      const fields: string[] = [];
      visit(parse(query), { Field: node => { fields.push(node.name.value); } });
      expect(fields).toContain('responseLanguage');
    }
  });
  it('requests language and resolved speech metadata in valid GraphQL documents', () => {
    const files = ['mutations/ReactorSendMessage.graphql', 'queries/ReactorConversation.graphql', 'mutations/ReactorSpeechSynthesize.graphql', 'mutations/ReactorSendVoiceMessage.graphql'];
    for (const file of files) {
      const fields: string[] = [];
      visit(parse(read(`hooks/graphql/${file}`)), { Field: node => { fields.push(node.name.value); } });
      expect(fields).toContain(file.includes('SpeechSynthesize') || file.includes('VoiceMessage') ? 'language' : 'responseLanguage');
    }
  });
  it('uses recorded response language for both manual and automatic read-aloud without the first-agent-voice default', () => {
    const chat = read('ReactorChat.tsx'), list = read('hooks/useScrollToBottom.tsx');
    expect(chat).toContain('speech.speakText(lastMsg.content, lastMsg.voice, 1.0, lastMsg.responseLanguage)');
    expect(list.match(/language=\{message.responseLanguage\}/g)).toHaveLength(2);
    expect(chat).not.toContain('voice: selectedPersona?.appearance?.voice?.[0]');
    expect(list).not.toContain('voice={message.voice || selectedPersona?.appearance?.voice?.[0]');
  });
});
